import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
      endpoint: process.env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
    });
  }

  return r2Client;
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ mediaId: string }> }
) {
  try {
    const session = await auth();
    const userId = Number(session?.user?.id);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { mediaId } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(mediaId)) {
      return NextResponse.json({ error: "Media not found." }, { status: 404 });
    }

    const result = await db.query(
      `SELECT object_key, mime_type
       FROM media_assets
       WHERE id = $1
       LIMIT 1`,
      [mediaId]
    );

    const media = result.rows[0];
    if (!media) {
      return NextResponse.json({ error: "Media not found." }, { status: 404 });
    }

    const bucket = process.env.R2_BUCKET_NAME;
    if (!bucket) {
      return NextResponse.json({ error: "R2 bucket is not configured." }, { status: 503 });
    }

    const signedUrl = await getSignedUrl(
      getR2Client(),
      new GetObjectCommand({
        Bucket: bucket,
        Key: media.object_key,
        ResponseContentType: media.mime_type,
        ResponseCacheControl: "private, no-store",
      }),
      { expiresIn: 300 }
    );

    return NextResponse.redirect(signedUrl, {
      status: 302,
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  } catch (error) {
    console.error("GET /api/media/[mediaId] error:", error);
    return NextResponse.json({ error: "Unable to access media." }, { status: 500 });
  }
}
