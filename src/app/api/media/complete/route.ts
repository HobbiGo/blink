import { NextRequest, NextResponse } from "next/server";
import { S3Client, HeadObjectCommand } from "@aws-sdk/client-s3";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

function buildPublicUrl(objectKey: string): string {
  const configuredBase = process.env.R2_PUBLIC_BASE_URL?.trim();
  if (!configuredBase) {
    throw new Error(
      "R2_PUBLIC_BASE_URL is not configured. Set it to the public R2 custom domain or enabled r2.dev URL."
    );
  }

  const baseUrl = new URL(configuredBase);
  if (baseUrl.protocol !== "https:" && baseUrl.protocol !== "http:") {
    throw new Error("R2_PUBLIC_BASE_URL must use HTTP or HTTPS.");
  }

  const encodedKey = objectKey
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  const normalizedBase = baseUrl.toString().replace(/\/+$/, "");
  return `${normalizedBase}/${encodedKey}`;
}

export async function POST(request: NextRequest) {
  const client = await db.connect();
  try {
    const session = await auth();
    const userId = Number(session?.user?.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const intentId = body.intentId;
    const width = Number.isFinite(Number(body.width)) ? Number(body.width) : null;
    const height = Number.isFinite(Number(body.height))
      ? Number(body.height)
      : null;
    const durationMs = Number.isFinite(Number(body.durationMs))
      ? Number(body.durationMs)
      : null;

    if (!intentId) {
      return NextResponse.json(
        { error: "intentId is required." },
        { status: 400 }
      );
    }

    await client.query("BEGIN");

    const intentRes = await client.query(
      `
      SELECT *
      FROM public.media_upload_intents
      WHERE id = $1 AND user_id = $2
      FOR UPDATE
      `,
      [intentId, userId]
    );

    const intent = intentRes.rows[0];
    if (!intent) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Upload intent not found." },
        { status: 404 }
      );
    }

    if (intent.status === "completed" && intent.media_id) {
      const existingAsset = await client.query(
        `SELECT * FROM public.media_assets WHERE id = $1`,
        [intent.media_id]
      );
      await client.query("COMMIT");
      return NextResponse.json({
        success: true,
        media: existingAsset.rows[0],
      });
    }

    const bucket = process.env.R2_BUCKET_NAME || "blin9-preview-media";
    const s3 = getR2Client();
    const head = await s3.send(
      new HeadObjectCommand({
        Bucket: bucket,
        Key: intent.object_key,
      })
    );

    const actualSize = Number(head.ContentLength ?? 0);
    const mimeType = (head.ContentType || intent.mime_type || "").toLowerCase();

    if (
      !Number.isFinite(actualSize) ||
      actualSize <= 0 ||
      actualSize > 100 * 1024 * 1024 ||
      actualSize !== Number(intent.expected_size_bytes)
    ) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Uploaded file size does not match the approved upload." },
        { status: 400 }
      );
    }

    const allowedMimeTypes = new Set([
      "image/jpeg",
      "image/png",
      "image/webp",
      "video/mp4",
      "video/webm",
      "video/quicktime",
    ]);
    if (!allowedMimeTypes.has(mimeType)) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Uploaded media type is not supported." },
        { status: 400 }
      );
    }

    const mediaType = mimeType.startsWith("video/") ? "video" : "image";
    const publicUrl = buildPublicUrl(intent.object_key);

    const assetRes = await client.query(
      `
      INSERT INTO public.media_assets (
        user_id,
        category,
        object_key,
        public_url,
        original_filename,
        mime_type,
        media_type,
        size_bytes,
        width,
        height,
        duration_ms,
        has_audio
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *
      `,
      [
        userId,
        intent.category || "feed",
        intent.object_key,
        publicUrl,
        intent.original_filename,
        mimeType,
        mediaType,
        actualSize,
        width,
        height,
        durationMs,
        mediaType === "video",
      ]
    );

    const media = assetRes.rows[0];

    await client.query(
      `
      UPDATE public.media_upload_intents
      SET status = 'completed',
          media_id = $1,
          completed_at = NOW()
      WHERE id = $2
      `,
      [media.id, intent.id]
    );

    await client.query("COMMIT");

    return NextResponse.json({
      success: true,
      media,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("POST /api/media/complete error:", error);
    return NextResponse.json(
      { error: "Unable to complete media upload." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
