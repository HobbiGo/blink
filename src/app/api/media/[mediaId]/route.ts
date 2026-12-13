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
      endpoint:
        process.env.R2_ENDPOINT ||
        `https://${accountId}.r2.cloudflarestorage.com`,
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
    const requestedVariant = _request.nextUrl.searchParams.get("variant");
    const variantKey = requestedVariant && ["thumbnail", "playback-mp4", "auto-cut-mp4", "audio-mp3", "captions-vtt"].includes(requestedVariant) ? requestedVariant : null;
    if (requestedVariant && !variantKey) return NextResponse.json({ error: "Media variant not found." }, { status: 404 });

    // R2 objects are private. Authorize access to the owning record before
    // issuing a short-lived URL; possession of a media UUID is not permission.
    // Handle Feed media with a Feed-only query. Do not let optional modules
    // (for example, Meet tables that are not yet migrated in Preview) break
    // image delivery for already-published Feed posts.
    const feedMedia = await db.query(
      `SELECT
         ma.object_key,
         ma.mime_type,
         ma.category,
         (
           ma.user_id = $2
           OR EXISTS (
             SELECT 1
             FROM feed_post_media fpm
             JOIN feed_posts p ON p.id = fpm.post_id
             JOIN feed_post_destinations d ON d.post_id = p.id
             WHERE fpm.media_id = ma.id
               AND p.status = 'published'
               AND p.moderation_status = 'approved'
               AND (
                 d.destination_type = 'public'
                 OR (
                   d.destination_type = 'company'
                   AND EXISTS (
                     SELECT 1
                     FROM company_members cm
                     JOIN companies c ON c.id = cm.company_id
                     WHERE cm.company_id = d.company_id
                       AND cm.user_id = $2
                       AND cm.membership_status = 'active'
                       AND c.status = 'active'
                   )
                 )
               )
           )
         ) AS can_access
       FROM media_assets ma
       WHERE ma.id = $1
       LIMIT 1`,
      [mediaId, userId]
    );

    const feedRecord = feedMedia.rows[0];
    if (feedRecord?.category === "feed") {
      if (feedRecord.can_access !== true) {
        return NextResponse.json({ error: "Media not found." }, { status: 404 });
      }

      const feedBucket = process.env.R2_BUCKET_NAME;
      if (!feedBucket) {
        return NextResponse.json({ error: "R2 bucket is not configured." }, { status: 503 });
      }
      let feedObjectKey = feedRecord.object_key;
      let feedMimeType = feedRecord.mime_type;
      if (variantKey) {
        const variant = await db.query(
          "SELECT object_key,mime_type FROM media_asset_variants WHERE media_id=$1 AND variant_key=$2 AND status='ready' LIMIT 1",
          [mediaId, variantKey],
        );
        if (variant.rows[0]) {
          feedObjectKey = variant.rows[0].object_key;
          feedMimeType = variant.rows[0].mime_type;
        } else {
          return NextResponse.json({ error: "Media variant is still processing or unavailable." }, { status: 404 });
        }
      }

      const feedSignedUrl = await getSignedUrl(
        getR2Client(),
        new GetObjectCommand({
          Bucket: feedBucket,
          Key: feedObjectKey,
          ResponseContentType: feedMimeType,
          ResponseCacheControl: "private, no-store",
        }),
        { expiresIn: 300 }
      );

      return NextResponse.redirect(feedSignedUrl, {
        status: 302,
        headers: { "Cache-Control": "private, no-store, max-age=0" },
      });
    }

    const result = await db.query(
      `SELECT
         ma.object_key,
         ma.mime_type,
         CASE
           WHEN ma.user_id = $2 THEN TRUE

           WHEN ma.category = 'feed' THEN EXISTS (
             SELECT 1
             FROM feed_post_media fpm
             JOIN feed_posts p ON p.id = fpm.post_id
             JOIN feed_post_destinations d ON d.post_id = p.id
             WHERE fpm.media_id = ma.id
               AND p.status = 'published'
               AND p.moderation_status = 'approved'
               AND (
                 d.destination_type = 'public'
                 OR (
                   d.destination_type = 'company'
                   AND EXISTS (
                     SELECT 1
                     FROM company_members cm
                     JOIN companies c ON c.id = cm.company_id
                     WHERE cm.company_id = d.company_id
                       AND cm.user_id = $2
                       AND cm.membership_status = 'active'
                       AND c.status = 'active'
                   )
                 )
                 OR (
                   d.destination_type = 'circle'
                   AND EXISTS (
                     SELECT 1
                     FROM blink_circle_members bcm
                     WHERE bcm.circle_id = d.circle_id
                       AND bcm.user_id = $2
                       AND bcm.status = 'active'
                   )
                 )
               )
           )

           WHEN ma.category = 'product' THEN EXISTS (
             SELECT 1
             FROM blink_product_media bpm
             JOIN blink_products p ON p.id = bpm.product_id
             WHERE bpm.media_id = ma.id
               AND (
                 (
                   p.status = 'published'
                   AND (p.listing_expires_at IS NULL OR p.listing_expires_at > NOW())
                 )
                 OR EXISTS (
                   SELECT 1
                   FROM company_members cm
                   JOIN companies c ON c.id = cm.company_id
                   WHERE cm.company_id = p.company_id
                     AND cm.user_id = $2
                     AND cm.membership_status = 'active'
                     AND c.status = 'active'
                 )
               )
           )

           WHEN ma.category = 'company' THEN EXISTS (
             SELECT 1
             FROM companies c
             WHERE c.logo_url = ma.public_url
               AND c.status = 'active'
           )

           WHEN ma.category = 'avatar' THEN EXISTS (
             SELECT 1
             FROM personal_profiles pp
             WHERE pp.user_id = ma.user_id
               AND pp.avatar_url = ma.public_url
               AND (
                 pp.visibility = 'public'
                 OR (
                   pp.visibility = 'connections'
                   AND EXISTS (
                     SELECT 1
                     FROM user_connections uc
                     WHERE uc.status = 'accepted'
                       AND (
                         (uc.requester_id = ma.user_id AND uc.recipient_id = $2)
                         OR
                         (uc.recipient_id = ma.user_id AND uc.requester_id = $2)
                       )
                   )
                 )
               )
           )

           WHEN ma.category = 'meet' THEN EXISTS (
             SELECT 1
             FROM blink_meet_files mf
             JOIN blink_meet_participants mp ON mp.meeting_id = mf.meeting_id
             JOIN blink_meetings mm ON mm.id = mf.meeting_id
             WHERE mf.media_id = ma.id
               AND mp.user_id = $2
               AND mp.left_at IS NULL
               AND mp.last_seen_at > NOW() - INTERVAL '45 seconds'
               AND mm.status = 'active'
           )

           WHEN ma.category = 'ad' THEN EXISTS (
             SELECT 1
             FROM blink_market_campaigns campaign
             WHERE campaign.creative_media_id = ma.id
               AND campaign.review_status = 'approved'
               AND campaign.billing_status = 'paid'
               AND campaign.status = 'active'
               AND campaign.starts_at <= NOW()
               AND campaign.ends_at > NOW()
           )

           ELSE FALSE
         END AS can_access
       FROM media_assets ma
       WHERE ma.id = $1
       LIMIT 1`,
      [mediaId, userId]
    );

    const media = result.rows[0];
    if (!media || media.can_access !== true) {
      // Use the same response for unknown and unauthorized IDs.
      return NextResponse.json({ error: "Media not found." }, { status: 404 });
    }

    const bucket = process.env.R2_BUCKET_NAME;
    if (!bucket) {
      return NextResponse.json({ error: "R2 bucket is not configured." }, { status: 503 });
    }
    let objectKey = media.object_key;
    let contentType = media.mime_type;
    if (variantKey) {
      const variant = await db.query(
        "SELECT object_key,mime_type FROM media_asset_variants WHERE media_id=$1 AND variant_key=$2 AND status='ready' LIMIT 1",
        [mediaId, variantKey],
      );
      if (variant.rows[0]) {
        objectKey = variant.rows[0].object_key;
        contentType = variant.rows[0].mime_type;
      } else if (variantKey === "thumbnail") {
        return NextResponse.json({ error: "Media variant is still processing." }, { status: 404 });
      }
    }

    const signedUrl = await getSignedUrl(
      getR2Client(),
      new GetObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        ResponseContentType: contentType,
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
