import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { auth } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const VIDEO_TYPES = new Set(["video/mp4", "video/webm"]);
const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const VIDEO_MAX_BYTES = 100 * 1024 * 1024;
const CATEGORIES = new Set(["feed", "product", "company", "avatar", "ad"]);

let r2Client: S3Client | null = null;

function getR2Client() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error("Cloudflare R2 credentials are not configured.");
  }

  if (!r2Client) {
    r2Client = new S3Client({
      region: process.env.R2_REGION || "auto",
      endpoint:
        process.env.R2_ENDPOINT ||
        `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
    });
  }

  return r2Client;
}

function extensionFor(mimeType: string) {
  const extensions: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/webm": "webm",
  };
  return extensions[mimeType];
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
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new Error("Invalid body");
      }
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const fileName = typeof body.fileName === "string" ? body.fileName.trim() : "";
    const mimeType = typeof body.mimeType === "string" ? body.mimeType : "";
    const sizeBytes = Number(body.sizeBytes);
    const category = typeof body.category === "string" ? body.category : "feed";
    const isImage = IMAGE_TYPES.has(mimeType);
    const isVideo = VIDEO_TYPES.has(mimeType);

    if (!fileName || fileName.length > 255 || !Number.isSafeInteger(sizeBytes) || sizeBytes <= 0) {
      return NextResponse.json({ error: "Invalid file name or size." }, { status: 400 });
    }
    if (!CATEGORIES.has(category)) {
      return NextResponse.json({ error: "Invalid media category." }, { status: 400 });
    }
    if (!isImage && !isVideo) {
      return NextResponse.json(
        { error: "Only JPG, PNG, WebP, GIF, MP4, and WebM files are allowed." },
        { status: 415 }
      );
    }
    const maxBytes = isImage ? IMAGE_MAX_BYTES : VIDEO_MAX_BYTES;
    if (sizeBytes > maxBytes) {
      return NextResponse.json(
        { error: isImage ? "Images must be 10 MB or smaller." : "Videos must be 100 MB or smaller." },
        { status: 413 }
      );
    }

    const bucket = process.env.R2_BUCKET_NAME;
    const publicBaseUrl = process.env.R2_PUBLIC_URL?.replace(/\/$/, "");
    if (!bucket || !publicBaseUrl) {
      return NextResponse.json(
        { error: "R2 bucket or public media URL is not configured." },
        { status: 503 }
      );
    }

    const mediaId = randomUUID();
    const objectKey = `${category}/${userId}/${mediaId}.${extensionFor(mimeType)}`;
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: objectKey,
      ContentType: mimeType,
      ContentLength: sizeBytes,
      CacheControl: "public, max-age=31536000, immutable",
    });
    const uploadUrl = await getSignedUrl(getR2Client(), command, { expiresIn: 300 });

    return NextResponse.json({
      success: true,
      upload: {
        mediaId,
        objectKey,
        uploadUrl,
        method: "PUT",
        expiresIn: 300,
        headers: { "Content-Type": mimeType },
        completeUrl: "/api/media/complete",
      },
    });
  } catch (error) {
    console.error("POST /api/media/upload error:", error);
    return NextResponse.json({ error: "Unable to prepare media upload." }, { status: 500 });
  }
}
