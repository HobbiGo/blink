import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let client: S3Client | null = null;
function getClient() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !accessKeyId || !secretAccessKey) throw new Error("Private media storage is not configured.");
  if (!client) {
    client = new S3Client({
      region: process.env.R2_REGION || "auto",
      endpoint: process.env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
    });
  }
  return client;
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ mediaId: string }> },
) {
  try {
    const session = await auth();
    const userId = Number(session?.user?.id);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { mediaId } = await context.params;
    if (!uuid.test(mediaId)) return NextResponse.json({ error: "File not found." }, { status: 404 });

    const access = await db.query(
      `SELECT ma.object_key, ma.mime_type, ma.original_filename, ma.size_bytes
       FROM media_assets ma
       JOIN blink_meet_files mf ON mf.media_id=ma.id
       JOIN blink_meetings m ON m.id=mf.meeting_id
       JOIN blink_meet_participants p ON p.meeting_id=m.id
       WHERE ma.id=$1 AND p.user_id=$2 AND p.left_at IS NULL
         AND p.last_seen_at > NOW() - INTERVAL '45 seconds'
         AND m.status='active' AND ma.category='meet'
       LIMIT 1`,
      [mediaId, userId],
    );
    const file = access.rows[0];
    if (!file) return NextResponse.json({ error: "File not found." }, { status: 404 });

    const bucket = process.env.R2_BUCKET_NAME;
    if (!bucket) return NextResponse.json({ error: "Private storage bucket is not configured." }, { status: 503 });

    const object = await getClient().send(new GetObjectCommand({
      Bucket: bucket,
      Key: file.object_key,
    }));
    if (!object.Body) return NextResponse.json({ error: "File content is unavailable." }, { status: 404 });

    const safeName = String(file.original_filename || "presentation.pptx").replace(/[\r\n"]/g, "_");
    return new NextResponse(object.Body.transformToWebStream(), {
      status: 200,
      headers: {
        "Content-Type": file.mime_type || "application/octet-stream",
        "Content-Length": String(object.ContentLength ?? file.size_bytes),
        "Content-Disposition": `inline; filename="${safeName}"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("GET /api/meet/files/[mediaId]/content:", error);
    return NextResponse.json({ error: "Unable to load presentation content." }, { status: 500 });
  }
}
