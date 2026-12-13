import { HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const VIDEO_TYPES = new Set(["video/mp4", "video/webm"]);
const AUDIO_TYPES = new Set(["audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg", "audio/aac"]);
const DOCUMENT_TYPES = new Set(["application/pdf", "application/vnd.openxmlformats-officedocument.presentationml.presentation"]);
const LIMITS = { image: 10 * 1024 * 1024, video: 100 * 1024 * 1024, audio: 20 * 1024 * 1024, document: 25 * 1024 * 1024 };

function getR2Client() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !accessKeyId || !secretAccessKey) throw new Error("Cloudflare R2 credentials are not configured.");
  return new S3Client({
    region: process.env.R2_REGION || "auto",
    endpoint: process.env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
}

function mediaType(mimeType: string, category: string): keyof typeof LIMITS | null {
  if (IMAGE_TYPES.has(mimeType)) return "image";
  if (VIDEO_TYPES.has(mimeType)) return "video";
  if (category === "feed" && AUDIO_TYPES.has(mimeType)) return "audio";
  if (category === "meet" && DOCUMENT_TYPES.has(mimeType)) return "document";
  return null;
}

export async function POST(request: NextRequest) {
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

  const mediaId = typeof body.mediaId === "string" ? body.mediaId : "";
  const objectKey = typeof body.objectKey === "string" ? body.objectKey : "";
  const fileName = typeof body.fileName === "string" ? body.fileName.trim() : "";
  const mimeType = typeof body.mimeType === "string" ? body.mimeType.toLowerCase() : "";
  const sizeBytes = Number(body.sizeBytes);
  const category = typeof body.category === "string" ? body.category : "";
  const type = mediaType(mimeType, category);

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(mediaId) ||
      !fileName || fileName.length > 255 || !Number.isSafeInteger(sizeBytes) || sizeBytes <= 0 ||
      !["feed","product","company","avatar","ad","meet"].includes(category) || !type || sizeBytes > LIMITS[type]) {
    return NextResponse.json({ error: "Invalid media metadata." }, { status: 400 });
  }

  const bucket = process.env.R2_BUCKET_NAME;
  if (!bucket) return NextResponse.json({ error: "R2 bucket is not configured." }, { status: 503 });

  const client = await db.connect();
  let transactionStarted = false;
  try {
    const intentResult = await client.query(
      `SELECT id, category, object_key, original_filename, mime_type, expected_size_bytes, status, expires_at, media_id
       FROM media_upload_intents WHERE id=$1 AND user_id=$2 LIMIT 1`,
      [mediaId, userId],
    );
    const intent = intentResult.rows[0];
    if (!intent) return NextResponse.json({ error: "Upload intent not found." }, { status: 404 });
    if (intent.status === "completed" && intent.media_id === mediaId) {
      const existing = await client.query(
        "SELECT id, public_url, category, media_type, mime_type, size_bytes, created_at FROM media_assets WHERE id=$1 AND user_id=$2",
        [mediaId, userId],
      );
      if (existing.rows[0]) return NextResponse.json({ success: true, media: existing.rows[0], alreadyCompleted: true });
    }
    if (intent.status !== "issued" || new Date(intent.expires_at).getTime() <= Date.now()) {
      return NextResponse.json({ error: "Upload intent expired or already used. Start a new upload." }, { status: 409 });
    }
    if (intent.category !== category || intent.object_key !== objectKey || intent.original_filename !== fileName ||
        intent.mime_type !== mimeType || Number(intent.expected_size_bytes) !== sizeBytes) {
      return NextResponse.json({ error: "Upload details do not match the issued upload intent." }, { status: 422 });
    }

    const head = await getR2Client().send(new HeadObjectCommand({ Bucket: bucket, Key: intent.object_key }));
    if (Number(head.ContentLength) !== sizeBytes || head.ContentType !== mimeType) {
      return NextResponse.json({ error: "Uploaded object failed verification." }, { status: 422 });
    }

    await client.query("BEGIN");
    transactionStarted = true;
    const locked = await client.query(
      "SELECT status FROM media_upload_intents WHERE id=$1 AND user_id=$2 FOR UPDATE",
      [mediaId, userId],
    );
    if (locked.rows[0]?.status !== "issued") {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return NextResponse.json({ error: "Upload intent has already been completed." }, { status: 409 });
    }

    const mediaUrl = `/api/media/${mediaId}`;
    const inserted = await client.query(
      `INSERT INTO media_assets
       (id,user_id,category,object_key,public_url,original_filename,mime_type,media_type,size_bytes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING id,public_url,category,media_type,mime_type,size_bytes,created_at`,
      [mediaId,userId,category,intent.object_key,mediaUrl,fileName,mimeType,type,sizeBytes],
    );

    await client.query(
      `UPDATE media_upload_intents SET status='completed', media_id=$1, completed_at=now()
       WHERE id=$1 AND user_id=$2 AND status='issued'`,
      [mediaId,userId],
    );

    // Processing jobs are queued only for media types that benefit from them.
    // No fake derivative is exposed; workers must mark variants ready after verification.
    if (type === "image" || type === "video") {
      await client.query(
        `INSERT INTO media_processing_jobs (media_id,job_type)
         VALUES ($1,'probe'),($1,'thumbnail')
         ON CONFLICT (media_id,job_type) DO NOTHING`,
        [mediaId],
      );
    } else if (type === "audio") {
      await client.query(
        "INSERT INTO media_processing_jobs (media_id,job_type) VALUES ($1,'probe') ON CONFLICT (media_id,job_type) DO NOTHING",
        [mediaId],
      );
    }
    if (type === "video") {
      await client.query(
        "INSERT INTO media_processing_jobs (media_id,job_type) VALUES ($1,'transcode') ON CONFLICT (media_id,job_type) DO NOTHING",
        [mediaId],
      );
    }
    if (type === "audio") {
      await client.query(
        "INSERT INTO media_processing_jobs (media_id,job_type) VALUES ($1,'audio-normalize') ON CONFLICT (media_id,job_type) DO NOTHING",
        [mediaId],
      );
    }
    // Speech-to-text is optional: do not create jobs that cannot run without a configured provider key.
    if ((type === "audio" || type === "video") && process.env.OPENAI_API_KEY) {
      await client.query(
        "INSERT INTO media_processing_jobs (media_id,job_type) VALUES ($1,'transcribe') ON CONFLICT (media_id,job_type) DO NOTHING",
        [mediaId],
      );
    }

    await client.query("COMMIT");
    transactionStarted = false;
    return NextResponse.json({ success: true, media: inserted.rows[0], processing: type === "image" || type === "video" || type === "audio" ? "queued" : "not_required" }, { status: 201 });
  } catch (error) {
    if (transactionStarted) await client.query("ROLLBACK").catch(() => undefined);
    console.error("POST /api/media/complete error:", error);
    return NextResponse.json({ error: "Unable to verify uploaded media." }, { status: 500 });
  } finally {
    client.release();
  }
}
