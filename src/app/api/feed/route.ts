
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type FeedDestination = "public" | "company";
type FeedVisibility = "public" | "private";

async function getAuthenticatedUser() {
  const session = await auth();
  const userId = Number(session?.user?.id);

  if (!Number.isInteger(userId) || userId <= 0) {
    return null;
  }

  return userId;
}

// GET /api/feed
// Load published posts visible to the authenticated user.
export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUser();

    if (!userId) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const query = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 100);

    const result = await db.query(
      `
      SELECT
        p.id,
        p.author_id,
        p.publisher_type,
        p.company_id,
        p.title,
        p.content,
        p.visibility,
        p.post_type,
        p.status,
        p.published_at,
        p.created_at,
        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', ma.id,
                'url', ma.public_url,
                'type', ma.media_type,
                'mimeType', ma.mime_type,
                'sizeBytes', ma.size_bytes
              )
              ORDER BY fpm.position
            )
            FROM feed_post_media fpm
            JOIN media_assets ma ON ma.id = fpm.media_id
            WHERE fpm.post_id = p.id
          ),
          '[]'::json
        ) AS media,
        u.name AS author_name,
        pp.avatar_url AS author_avatar_url,
        publisher.company_name AS publisher_company_name,

        (SELECT COUNT(*)::int FROM feed_likes l WHERE l.post_id = p.id) AS like_count,
        (SELECT COUNT(*)::int FROM feed_comments c WHERE c.post_id = p.id AND c.status = 'active') AS comment_count,
        (SELECT COUNT(*)::int FROM feed_shares s WHERE s.post_id = p.id) AS share_count,
        EXISTS (
          SELECT 1 FROM feed_likes l
          WHERE l.post_id = p.id AND l.user_id = $1
        ) AS viewer_liked,
        EXISTS (
          SELECT 1 FROM feed_follows f
          WHERE f.follower_user_id = $1
            AND (
              (p.publisher_type = 'personal' AND f.target_type = 'personal' AND f.target_user_id = p.author_id)
              OR
              (p.publisher_type = 'company' AND f.target_type = 'company' AND f.target_company_id = p.company_id)
            )
        ) AS viewer_follows,

        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'type', d.destination_type,
                'company_id', d.company_id,
                'company_name', destination_company.company_name
              )
              ORDER BY d.destination_type
            )
            FROM feed_post_destinations d
            LEFT JOIN companies destination_company
              ON destination_company.id = d.company_id
            WHERE d.post_id = p.id
          ),
          '[]'::json
        ) AS destinations

      FROM feed_posts p

      LEFT JOIN users u
        ON u.id = p.author_id

      LEFT JOIN personal_profiles pp
        ON pp.user_id = p.author_id

      LEFT JOIN companies publisher
        ON publisher.id = p.company_id

      WHERE
        p.status = 'published'
        AND p.moderation_status = 'approved'
        AND (
          (p.visibility = 'public' AND EXISTS (
            SELECT 1 FROM feed_post_destinations public_destination
            WHERE public_destination.post_id = p.id
              AND public_destination.destination_type = 'public'
          ))
          OR (p.visibility = 'private' AND p.author_id = $1)
          OR EXISTS (
            SELECT 1 FROM feed_post_destinations company_destination
            JOIN company_members cm ON cm.company_id = company_destination.company_id
            JOIN companies c ON c.id = cm.company_id
            WHERE company_destination.post_id = p.id
              AND company_destination.destination_type = 'company'
              AND p.visibility = 'public'
              AND cm.user_id = $1
              AND cm.membership_status = 'active'
              AND c.status = 'active'
          )
        )

        AND (
          $2 = ''
          OR COALESCE(p.title, '') ILIKE '%' || $2 || '%'
          OR p.content ILIKE '%' || $2 || '%'
          OR COALESCE(u.name, '') ILIKE '%' || $2 || '%'
          OR COALESCE(publisher.company_name, '') ILIKE '%' || $2 || '%'
        )



      ORDER BY
        p.published_at DESC NULLS LAST,
        p.created_at DESC

      LIMIT 30
      `,
      [userId, query]
    );

    // Promote eligible scheduled campaigns and expire completed ones before delivery.
    await db.query(
      `UPDATE blink_market_campaigns
       SET status='completed',updated_at=NOW()
       WHERE status IN ('scheduled','active') AND ends_at<=NOW()`,
    );
    await db.query(
      `UPDATE blink_market_campaigns
       SET status='active',updated_at=NOW()
       WHERE status='scheduled' AND starts_at<=NOW() AND ends_at>NOW()
         AND review_status='approved' AND billing_status='paid'`,
    );
    const sponsoredResult = await db.query(
      `SELECT c.id,c.headline,c.body,c.destination_url,c.campaign_type,c.product_id,
              co.company_name,ma.public_url AS creative_url,ma.media_type AS creative_type,
              p.name AS product_name
       FROM blink_market_campaigns c
       JOIN companies co ON co.id=c.company_id
       JOIN media_assets ma ON ma.id=c.creative_media_id
       LEFT JOIN blink_products p ON p.id=c.product_id
       WHERE c.placement='feed'
         AND c.status='active'
         AND c.review_status='approved'
         AND c.billing_status='paid'
         AND c.starts_at<=NOW()
         AND c.ends_at>NOW()
         AND co.status='active'
       ORDER BY c.starts_at DESC
       LIMIT 4`,
    );

    return NextResponse.json({
      success: true,
      posts: result.rows,
      sponsoredCampaigns: sponsoredResult.rows,
    });
  } catch (error) {
    console.error("GET /api/feed error:", error);

    return NextResponse.json(
      { error: "Unable to load feed." },
      { status: 500 }
    );
  }
}

// POST /api/feed
// Create and immediately publish a text post.
export async function POST(request: NextRequest) {
  const client = await db.connect();

  let transactionStarted = false;

  try {
    const userId = await getAuthenticatedUser();

    if (!userId) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const content =
      typeof body.content === "string"
        ? body.content.trim()
        : "";

    const title =
      typeof body.title === "string"
        ? body.title.trim()
        : null;

    const publisherType = body.publisherType;
    const requestedMediaIds: unknown[] = Array.isArray(body.mediaIds)
      ? body.mediaIds
      : [];

    if (requestedMediaIds.length > 5) {
      return NextResponse.json(
        { error: "A post can contain up to 5 media files." },
        { status: 400 }
      );
    }

    const mediaIds = requestedMediaIds.filter(
      (id): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)
    );

    if (mediaIds.length !== requestedMediaIds.length || new Set(mediaIds).size !== mediaIds.length) {
      return NextResponse.json(
        { error: "Invalid media attachment list." },
        { status: 400 }
      );
    }

    if (body.visibility !== undefined && body.visibility !== "public" && body.visibility !== "private") {
      return NextResponse.json({ error: "Invalid post visibility." }, { status: 400 });
    }
    if (body.visibility !== undefined && body.visibility !== "public" && body.visibility !== "private") {
      return NextResponse.json({ error: "Invalid post visibility." }, { status: 400 });
    }
    const visibility: FeedVisibility = body.visibility === "private" ? "private" : "public";
    const includeCompanySpace = body.includeCompanySpace === true;
    const requestedDestinations: unknown[] =
      Array.isArray(body.destinations)
        ? body.destinations
        : [];

    if ((!content && mediaIds.length === 0) || content.length > 5000) {
      return NextResponse.json(
        {
          error: "Add text or at least one media file. Post text cannot exceed 5000 characters.",
        },
        { status: 400 }
      );
    }

    if (title && title.length > 200) {
      return NextResponse.json(
        {
          error: "Title cannot exceed 200 characters.",
        },
        { status: 400 }
      );
    }

    if (
      publisherType !== "personal" &&
      publisherType !== "company"
    ) {
      return NextResponse.json(
        { error: "Invalid publisher type." },
        { status: 400 }
      );
    }

    const validDestinations = ["public", "company"];

    if (
      requestedDestinations.some(
        (destination: unknown) =>
          typeof destination !== "string" ||
          !validDestinations.includes(destination)
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Only Public Feed and Company Space are currently available. Circle integration is pending.",
        },
        { status: 400 }
      );
    }

    const requestedDestinationTypes = requestedDestinations as FeedDestination[];
    let destinations: FeedDestination[] = [];

    await client.query("BEGIN");
    transactionStarted = true;

    const settingsResult = await client.query(
      `
      SELECT
        active_account_type,
        active_company_id

      FROM user_account_settings

      WHERE user_id = $1

      FOR UPDATE
      `,
      [userId]
    );

    const settings = settingsResult.rows[0];

    if (
      !settings ||
      settings.active_account_type !== publisherType
    ) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return NextResponse.json(
        { error: "The selected account is not active." },
        { status: 403 }
      );
    }

    let companyId: string | null = null;

    if (publisherType === "company") {
      companyId = settings.active_company_id;

      if (!companyId) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return NextResponse.json(
          { error: "No active company selected." },
          { status: 400 }
        );
      }

      const membershipResult = await client.query(
        `
        SELECT cm.id

        FROM company_members cm

        JOIN companies c
          ON c.id = cm.company_id

        WHERE cm.company_id = $1
          AND cm.user_id = $2
          AND cm.membership_status = 'active'
          AND c.status = 'active'

        LIMIT 1
        `,
        [companyId, userId]
      );

      if (membershipResult.rowCount === 0) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return NextResponse.json(
          {
            error: "Active company membership required.",
          },
          { status: 403 }
        );
      }
    }

    if (includeCompanySpace && (publisherType !== "company" || visibility !== "public")) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return NextResponse.json({ error: "Company Space sharing is available only for public Company Account posts." }, { status: 403 });
    }

    if (requestedDestinationTypes.includes("company") !== includeCompanySpace) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return NextResponse.json({ error: "Invalid Company Space destination." }, { status: 400 });
    }

    destinations = [
      ...(visibility === "public" ? ["public" as FeedDestination] : []),
      ...(publisherType === "company" && includeCompanySpace ? ["company" as FeedDestination] : []),
    ];

    if (
      publisherType === "personal" &&
      destinations.includes("company")
    ) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return NextResponse.json(
        {
          error:
            "Switch to an active Company Account to publish to Company Space.",
        },
        { status: 403 }
      );
    }

    let postType: "text" | "image" | "video" = "text";

    if (mediaIds.length > 0) {
      const ownedMedia = await client.query(
        `SELECT id, media_type
         FROM media_assets
         WHERE user_id = $1
           AND id = ANY($2::uuid[])
           AND category = 'feed'`,
        [userId, mediaIds]
      );

      if (ownedMedia.rowCount !== mediaIds.length) {
        await client.query("ROLLBACK");
        transactionStarted = false;
        return NextResponse.json(
          { error: "One or more media files are unavailable or do not belong to your account." },
          { status: 403 }
        );
      }

      postType = ownedMedia.rows.some(
        (media: { media_type: string }) => media.media_type === "video"
      )
        ? "video"
        : "image";
    }

    const postResult = await client.query(
      `
      INSERT INTO feed_posts (
        author_id,
        publisher_type,
        company_id,
        title,
        content,
        visibility,
        post_type,
        status,
        moderation_status,
        published_at
      )

      VALUES (
        $1,
        $2,
        $3,
        $4,
        $5,
        $6,
        $7,
        'published',
        'approved',
        NOW()
      )

      RETURNING *
      `,
      [
        userId,
        publisherType,
        companyId,
        title || null,
        content,
        visibility,
        postType,
      ]
    );

    const post = postResult.rows[0];

    if (mediaIds.length > 0) {
      for (let index = 0; index < mediaIds.length; index += 1) {
        await client.query(
          `INSERT INTO feed_post_media (post_id, media_id, position)
           VALUES ($1, $2, $3)`,
          [post.id, mediaIds[index], index]
        );
      }
    }

    for (const destination of destinations) {
      await client.query(
        `
        INSERT INTO feed_post_destinations (
          post_id,
          destination_type,
          company_id
        )

        VALUES ($1, $2, $3)
        `,
        [
          post.id,
          destination,
          destination === "company" ? companyId : null,
        ]
      );
    }

    await client.query("COMMIT");
    transactionStarted = false;

    return NextResponse.json(
      {
        success: true,
        message: "Post published successfully.",
        post,
      },
      { status: 201 }
    );
  } catch (error) {
    if (transactionStarted) {
      await client.query("ROLLBACK");
    }

    console.error("POST /api/feed error:", error);

    return NextResponse.json(
      { error: "Unable to publish post." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
