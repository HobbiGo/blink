import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const VIDEO_TYPES = new Set([
  "video/mp4",
  "video/webm",
]);
const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const VIDEO_MAX_BYTES = 100 * 1024 * 1024;
const CATEGORIES = new Set([
  "feed",
  "product",
  "company",
  "avatar",
]);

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
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  return r2Client;
}

function safeExtension(fileName: string, mimeType: string) {
  const extension = fileName.split(".").pop()?.toLowerCase();
  const allowed = new Set([
    "jpg",
    "jpeg",
    "png",
    "webp",
    "gif",
    "mp4",
    "webm",
  ]);

  if (extension && allowed.has(extension)) return extension;

  const fallback: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/webm": "webm",
  };

  return fallback[mimeType];
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    const userId = Number(session?.user?.id);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const categoryValue = formData.get("category");
    const category =
      typeof categoryValue === "string" ? categoryValue : "feed";

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "A file is required." },
        { status: 400 }
      );
    }

    if (!CATEGORIES.has(category)) {
      return NextResponse.json(
        { error: "Invalid media category." },
        { status: 400 }
      );
    }

    const isImage = IMAGE_TYPES.has(file.type);
    const isVideo = VIDEO_TYPES.has(file.type);

    if (!isImage && !isVideo) {
      return NextResponse.json(
        { error: "Only JPG, PNG, WebP, GIF, MP4, and WebM files are allowed." },
        { status: 415 }
      );
    }

    const maxBytes = isImage ? IMAGE_MAX_BYTES : VIDEO_MAX_BYTES;

    if (file.size <= 0 || file.size > maxBytes) {
      return NextResponse.json(
        {
          error: isImage
            ? "Images must be smaller than or equal to 10 MB."
            : "Videos must be smaller than or equal to 100 MB.",
        },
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

    const extension = safeExtension(file.name, file.type);
    const mediaId = randomUUID();
    const objectKey = `${category}/${userId}/${mediaId}.${extension}`;
    const bytes = Buffer.from(await file.arrayBuffer());

    await getR2Client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        Body: bytes,
        ContentType: file.type,
        ContentLength: bytes.byteLength,
        CacheControl: "public, max-age=31536000, immutable",
      })
    );

    const publicUrl = `${publicBaseUrl}/${objectKey
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`;

    try {
      await db.query(
        `INSERT INTO media_assets (
          id,
          user_id,
          category,
          object_key,
          public_url,
          original_filename,
          mime_type,
          media_type,
          size_bytes
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          mediaId,
          userId,
          category,
          objectKey,
          publicUrl,
          file.name.slice(0, 255),
          file.type,
          isImage ? "image" : "video",
          bytes.byteLength,
        ]
      );
    } catch (databaseError) {
      console.error("R2 metadata insert failed:", databaseError);
      return NextResponse.json(
        {
          error:
            "The file was uploaded, but its media record could not be saved. Contact support before retrying.",
          mediaId,
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        media: {
          id: mediaId,
          url: publicUrl,
          category,
          type: isImage ? "image" : "video",
          mimeType: file.type,
          sizeBytes: bytes.byteLength,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/media/upload error:", error);
    return NextResponse.json(
      { error: "Unable to upload media." },
      { status: 500 }
    );
  }
}
