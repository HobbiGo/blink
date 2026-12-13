import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { auth } from "@/lib/auth";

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
    "audio/mpeg": "mp3",
    "audio/mp4": "m4a",
    "audio/wav": "wav",
    "audio/ogg": "ogg",
    "audio/aac": "aac",
    "application/pdf": "pdf",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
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
    const isAudio = AUDIO_TYPES.has(mimeType);
    const isDocument = DOCUMENT_TYPES.has(mimeType);

    if (!fileName || fileName.length > 255 || !Number.isSafeInteger(sizeBytes) || sizeBytes <= 0) {
      return NextResponse.json({ error: "Invalid file name or size." }, { status: 400 });
    }
    if (!CATEGORIES.has(category)) {
      return NextResponse.json({ error: "Invalid media category." }, { status: 400 });
    }
    if (!isImage && !isVideo && !(category === "feed" && isAudio) && !(category === "meet" && isDocument)) {
      return NextResponse.json(
        { error: "Supported files: JPG, PNG, WebP, GIF, MP4, WebM, MP3, M4A, WAV, OGG, AAC, PDF, and PPTX (documents for Meet only)." },
        { status: 415 }
      );
    }

    const maxBytes = isImage ? IMAGE_MAX_BYTES : isVideo ? VIDEO_MAX_BYTES : isAudio ? AUDIO_MAX_BYTES : DOCUMENT_MAX_BYTES;
    if (sizeBytes > maxBytes) {
      return NextResponse.json(
        { error: isImage ? "Images must be 10 MB or smaller." : isVideo ? "Videos must be 100 MB or smaller." : isAudio ? "Audio files must be 20 MB or smaller." : "PDF and PPTX files must be 25 MB or smaller." },
        { status: 413 }
      );
    }

    const bucket = process.env.R2_BUCKET_NAME;
    if (!bucket) {
      return NextResponse.json(
        { error: "R2 bucket is not configured." },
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
      CacheControl: "private, no-store",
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
