import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const VIDEO_TYPES = new Set(["video/mp4", "video/webm"]);
const AUDIO_TYPES = new Set(["audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg", "audio/aac"]);
const DOCUMENT_TYPES = new Set(["application/pdf", "application/vnd.openxmlformats-officedocument.presentationml.presentation"]);
const LIMITS: Record<string, number> = {
  image: 10 * 1024 * 1024,
  video: 100 * 1024 * 1024,
  audio: 20 * 1024 * 1024,
  document: 25 * 1024 * 1024,
};
// BLIN9 is Personal Account + social publishing. Legacy Company/Market/Ads
// categories remain readable for old assets but cannot receive new uploads.
const CATEGORIES = new Set(["feed", "avatar"]);

let r2Client: S3Client | null = null;

function getR2Client() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !accessKeyId || !secretAccessKey) throw new Error("Cloudflare R2 credentials are not configured.");
  if (!r2Client) {
    r2Client = new S3Client({
      region: process.env.R2_REGION || "auto",
      endpoint: process.env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
    });
  }
  return r2Client;
}

function mediaDetails(mimeType: string, category: string) {
  if (IMAGE_TYPES.has(mimeType)) return { type: "image", extension: ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" } as Record<string,string>)[mimeType] };
  if (VIDEO_TYPES.has(mimeType)) return { type: "video", extension: mimeType === "video/mp4" ? "mp4" : "webm" };
  if (category === "feed" && AUDIO_TYPES.has(mimeType)) return { type: "audio", extension: ({ "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/wav": "wav", "audio/ogg": "ogg", "audio/aac": "aac" } as Record<string,string>)[mimeType] };
  if (category === "meet" && DOCUMENT_TYPES.has(mimeType)) return { type: "document", extension: mimeType === "application/pdf" ? "pdf" : "pptx" };
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    const userId = Number(session?.user?.id);
    if (!Number.isSafeInteger(userId) || userId <= 0) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    let body: Record<string, unknown>;
    try {
      body = await request.json();
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid body");
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const fileName = typeof body.fileName === "string" ? body.fileName.trim() : "";
    const mimeType = typeof body.mimeType === "string" ? body.mimeType.toLowerCase() : "";
    const sizeBytes = Number(body.sizeBytes);
    const category = typeof body.category === "string" ? body.category : "feed";
    const details = mediaDetails(mimeType, category);

    if (!fileName || fileName.length > 255 || !Number.isSafeInteger(sizeBytes) || sizeBytes <= 0) {
      return NextResponse.json({ error: "Invalid file name or size." }, { status: 400 });
    }
    if (!CATEGORIES.has(category)) return NextResponse.json({ error: "BLIN9 upload only supports Personal Feed and profile media." }, { status: 400 });
    if (!details) return NextResponse.json({ error: "Unsupported media type for this category." }, { status: 415 });
    if (sizeBytes > LIMITS[details.type]) return NextResponse.json({ error: `${details.type} files exceed the allowed upload size.` }, { status: 413 });

    const bucket = process.env.R2_BUCKET_NAME;
    if (!bucket) return NextResponse.json({ error: "R2 bucket is not configured." }, { status: 503 });

    const mediaId = randomUUID();
    const objectKey = `${category}/${userId}/${mediaId}.${details.extension}`;
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    const client = getR2Client();
    const command = new PutObjectCommand({
      Bucket: bucket, Key: objectKey, ContentType: mimeType, ContentLength: sizeBytes,
      CacheControl: "private, no-store",
    });
    const uploadUrl = await getSignedUrl(client, command, { expiresIn: 300 });

    // Persist the intent before returning the signed URL. Completion must match
    // this owner-bound record; clients cannot choose arbitrary R2 object keys.
    await db.query(
      `INSERT INTO media_upload_intents
       (id, user_id, category, object_key, original_filename, mime_type, expected_size_bytes, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [mediaId, userId, category, objectKey, fileName, mimeType, sizeBytes, expiresAt],
    );

    return NextResponse.json({
      success: true,
      upload: {
        mediaId, objectKey, uploadUrl, method: "PUT", expiresIn: 300,
        headers: { "Content-Type": mimeType }, completeUrl: "/api/media/complete",
      },
    });
  } catch (error) {
    console.error("POST /api/media/upload error:", error);
    return NextResponse.json({ error: "Unable to prepare media upload." }, { status: 500 });
  }
}
