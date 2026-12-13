import { HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const VIDEO_TYPES = new Set(["video/mp4", "video/webm"]);
const AUDIO_TYPES = new Set(["audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg", "audio/aac"]);
const AUDIO_MAX_BYTES = 20 * 1024 * 1024;
const DOCUMENT_TYPES = new Set(["application/pdf", "application/vnd.openxmlformats-officedocument.presentationml.presentation"]);
const DOCUMENT_MAX_BYTES = 25 * 1024 * 1024;
const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const VIDEO_MAX_BYTES = 100 * 1024 * 1024;
const CATEGORIES = new Set(["feed", "product", "company", "avatar", "ad", "meet"]);

function getR2Client() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error("Cloudflare R2 credentials are not configured.");
  }
  return new S3Client({
    region: process.env.R2_REGION || "auto",
    endpoint: process.env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    const userId = Number(session?.user?.id);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    let body: Record<string, unknown>;
    try {
      body = await request.json();
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid body");
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const mediaId = typeof body.mediaId === "string" ? body.mediaId : "";
    const objectKey = typeof body.objectKey === "string" ? body.objectKey : "";
    const fileName = typeof body.fileName === "string" ? body.fileName.trim() : "";
    const mimeType = typeof body.mimeType === "string" ? body.mimeType : "";
    const sizeBytes = Number(body.sizeBytes);
    const category = typeof body.category === "string" ? body.category : "";

    if (
      !/^[0-9a-f-]{36}$/i.test(mediaId) ||
      !fileName ||
      fileName.length > 255 ||
      !Number.isSafeInteger(sizeBytes) ||
      sizeBytes <= 0 ||
      !CATEGORIES.has(category)
    ) {
      return NextResponse.json({ error: "Invalid media metadata." }, { status: 400 });
    }

    const isImage = IMAGE_TYPES.has(mimeType);
    const isVideo = VIDEO_TYPES.has(mimeType);
    const isAudio = AUDIO_TYPES.has(mimeType);
    const isDocument = DOCUMENT_TYPES.has(mimeType) && category === "meet";
    const maxBytes = isImage ? IMAGE_MAX_BYTES : isVideo ? VIDEO_MAX_BYTES : isAudio ? AUDIO_MAX_BYTES : DOCUMENT_MAX_BYTES;
    if ((!isImage && !isVideo && !(category === "feed" && isAudio) && !isDocument) || sizeBytes > maxBytes) {
      return NextResponse.json({ error: "Media type or file size is not allowed." }, { status: 400 });
    }

    const expectedPrefix = `${category}/${userId}/${mediaId}.`;
    if (!objectKey.startsWith(expectedPrefix) || objectKey.includes("..")) {
      return NextResponse.json({ error: "Invalid media object key." }, { status: 400 });
    }

    const bucket = process.env.R2_BUCKET_NAME;
    if (!bucket) {
      return NextResponse.json({ error: "R2 bucket is not configured." }, { status: 503 });
    }

    const head = await getR2Client().send(
      new HeadObjectCommand({ Bucket: bucket, Key: objectKey })
    );
    if (
      Number(head.ContentLength) !== sizeBytes ||
      head.ContentType !== mimeType ||
      sizeBytes > maxBytes
    ) {
      return NextResponse.json({ error: "Uploaded object failed verification." }, { status: 422 });
    }

    // Store an application URL. The private R2 object is only exposed through
    // the authenticated route that issues a short-lived signed GET URL.
    const mediaUrl = `/api/media/${mediaId}`;
    const result = await db.query(
      `INSERT INTO media_assets (
        id, user_id, category, object_key, public_url,
        original_filename, mime_type, media_type, size_bytes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (id) DO NOTHING
      RETURNING id, public_url, category, media_type, mime_type, size_bytes, created_at`,
      [mediaId, userId, category, objectKey, mediaUrl, fileName, mimeType, isImage ? "image" : isVideo ? "video" : isAudio ? "audio" : "document", sizeBytes]
    );

    if (!result.rows[0]) {
      return NextResponse.json({ error: "Media record already exists or could not be saved." }, { status: 409 });
    }

    return NextResponse.json({ success: true, media: result.rows[0] }, { status: 201 });
  } catch (error) {
    console.error("POST /api/media/complete error:", error);
    return NextResponse.json({ error: "Unable to verify uploaded media." }, { status: 500 });
  }
}
