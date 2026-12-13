import { NextRequest, NextResponse } from "next/server";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import crypto from "crypto";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

const MAX_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB

function getR2Client() {
  const endpoint = process.env.R2_ENDPOINT;
  const region = process.env.R2_REGION || "auto";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error("Missing R2 environment configuration.");
  }

  return new S3Client({
    region,
    endpoint,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
}

function sanitizeFilename(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "upload.bin";
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    const userId = Number(session?.user?.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const bucket = process.env.R2_BUCKET_NAME || "blin9-preview-media";
    const body = await request.json();

    const originalFilename =
      typeof body.filename === "string"
        ? sanitizeFilename(body.filename)
        : "media-file";
    const mimeType =
      typeof body.mimeType === "string" ? body.mimeType.trim() : "";
    const sizeBytes = Number(body.sizeBytes || 0);
    const category =
      typeof body.category === "string" && body.category.trim()
        ? body.category.trim().slice(0, 40)
        : "feed";

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        {
          error:
            "Unsupported media format. Use JPG, PNG, WebP, MP4, WebM, or MOV.",
        },
        { status: 400 }
      );
    }

    if (
      !Number.isFinite(sizeBytes) ||
      sizeBytes <= 0 ||
      sizeBytes > MAX_SIZE_BYTES
    ) {
      return NextResponse.json(
        { error: "File size must be between 1 byte and 100 MB." },
        { status: 400 }
      );
    }

    const objectKey = `users/${userId}/${category}/${Date.now()}-${crypto
      .randomBytes(6)
      .toString("hex")}-${originalFilename}`;

    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 menit

    const intentResult = await db.query(
      `
      INSERT INTO public.media_upload_intents (
        user_id,
        category,
        object_key,
        original_filename,
        mime_type,
        expected_size_bytes,
        status,
        expires_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7)
      RETURNING id, object_key, expires_at
      `,
      [
        userId,
        category,
        objectKey,
        originalFilename,
        mimeType,
        sizeBytes,
        expiresAt,
      ]
    );

    const s3 = getR2Client();
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: objectKey,
      ContentType: mimeType,
    });

    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 600 });

    return NextResponse.json({
      success: true,
      intentId: intentResult.rows[0].id,
      objectKey,
      bucket,
      uploadUrl,
      expiresAt: intentResult.rows[0].expires_at,
    });
  } catch (error) {
    console.error("POST /api/media/upload error:", error);
    return NextResponse.json(
      { error: "Unable to create upload URL." },
      { status: 500 }
    );
  }
}
