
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

  await db.query(
    `INSERT INTO user_account_settings (user_id, active_account_type, active_company_id)
     VALUES ($1, 'personal', NULL) ON CONFLICT (user_id) DO NOTHING`,
    [userId],
  );
  await db.query(
    `INSERT INTO personal_profiles (user_id, full_name)
     VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING`,
    [userId, typeof session?.user?.name === "string" ? session.user.name.trim().slice(0, 150) : null],
  );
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
    const followingOnly = request.nextUrl.searchParams.get("following") === "1";
    const rawAuthorId = request.nextUrl.searchParams.get("authorId");
        const authorId = rawAuthorId && /^\d+$/.test(rawAuthorId) ? Number(rawAuthorId) : null;
    const requestedLimit = Number(request.nextUrl.searchParams.get("limit") || (authorId ? 20 : 30));
    const limit = Number.isInteger(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 50) : 30;
    const requestedOffset = Number(request.nextUrl.searchParams.get("offset") || 0);
    const offset = Number.isInteger(requestedOffset) ? Math.max(requestedOffset, 0) : 0;
    const rawCursor = request.nextUrl.searchParams.get("cursor");
    let cursor: { sortAt: string; createdAt: string; id: string } | null = null;
    if (rawCursor) {
      try {
        const decoded = JSON.parse(Buffer.from(rawCursor, "base64url").toString("utf8"));
        const validDate = (value: unknown) => typeof value === "string" && !Number.isNaN(Date.parse(value));
        if (!decoded || !validDate(decoded.sortAt) || !validDate(decoded.createdAt) ||
            typeof decoded.id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(decoded.id)) {
          throw new Error("Invalid cursor");
        }
        cursor = { sortAt: decoded.sortAt, createdAt: decoded.createdAt, id: decoded.id };
      } catch {
        return NextResponse.json({ error: "Invalid feed cursor. Refresh the feed and try again." }, { status: 400 });
      }
    }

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
        p.media_layout,
        p.status,
        p.published_at,
        p.created_at,
        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', ma.id,
                'url', ma.public_url,
                'playbackUrl', CASE
                  WHEN ma.media_type = 'video' AND EXISTS (
                    SELECT 1 FROM media_asset_variants auto_cut
                    WHERE auto_cut.media_id = ma.id
                      AND auto_cut.variant_key = 'auto-cut-mp4'
                      AND auto_cut.status = 'ready'
                  ) THEN '/api/media/' || ma.id || '?variant=auto-cut-mp4'
                  WHEN ma.media_type = 'video' AND EXISTS (
                    SELECT 1 FROM media_asset_variants playback
                    WHERE playback.media_id = ma.id
                      AND playback.variant_key = 'playback-mp4'
                      AND playback.status = 'ready'
                  ) THEN '/api/media/' || ma.id || '?variant=playback-mp4'
                  ELSE ma.public_url
                END,
                'thumbnailUrl', CASE
                  WHEN EXISTS (
                    SELECT 1 FROM media_asset_variants thumbnail
                    WHERE thumbnail.media_id = ma.id
                      AND thumbnail.variant_key = 'thumbnail'
                      AND thumbnail.status = 'ready'
                  ) THEN '/api/media/' || ma.id || '?variant=thumbnail'
                  ELSE NULL
                END,
                'transcriptUrl', CASE
                  WHEN EXISTS (
                    SELECT 1 FROM media_asset_variants transcript
                    WHERE transcript.media_id = ma.id
                      AND transcript.variant_key = 'captions-vtt'
                      AND transcript.status = 'ready'
                  ) THEN '/api/media/' || ma.id || '?variant=captions-vtt'
                  ELSE NULL
                END,
                'audioPlaybackUrl', CASE
                  WHEN ma.media_type = 'audio' AND EXISTS (
                    SELECT 1 FROM media_asset_variants audio_variant
                    WHERE audio_variant.media_id = ma.id
                      AND audio_variant.variant_key = 'audio-mp3'
                      AND audio_variant.status = 'ready'
                  ) THEN '/api/media/' || ma.id || '?variant=audio-mp3'
                  ELSE ma.public_url
                END,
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
        pp.username AS author_username,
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
        AND (
          $3::boolean = false
          OR (p.publisher_type = 'personal' AND EXISTS (
            SELECT 1 FROM feed_follows following
            WHERE following.follower_user_id = $1
              AND following.target_type = 'personal'
              AND following.target_user_id = p.author_id
          ))
        )
        AND ($4::integer IS NULL OR (p.publisher_type = 'personal' AND p.author_id = $4))
        AND (
          $7::timestamptz IS NULL
          OR (COALESCE(p.published_at, p.created_at), p.created_at, p.id)
             < ($7::timestamptz, $8::timestamptz, $9::uuid)
        )

      ORDER BY
        COALESCE(p.published_at, p.created_at) DESC,
        p.created_at DESC,
        p.id DESC

      LIMIT $5
      OFFSET CASE WHEN $7::timestamptz IS NULL THEN $6 ELSE 0 END
      `,
      [userId, query, followingOnly, authorId, limit + 1, offset,
       cursor?.sortAt ?? null, cursor?.createdAt ?? null, cursor?.id ?? null]
    );

    const hasMore = result.rows.length > limit;
    const posts = hasMore ? result.rows.slice(0, limit) : result.rows;
    const lastPost = posts[posts.length - 1];
    const nextCursor = hasMore && lastPost
      ? Buffer.from(JSON.stringify({
          sortAt: lastPost.published_at || lastPost.created_at,
          createdAt: lastPost.created_at,
          id: lastPost.id,
        })).toString("base64url")
      : null;
    return NextResponse.json({
      success: true,
      posts,
      hasMore,
      nextCursor,
      nextOffset: offset + posts.length,
      sponsoredCampaigns: [],
    }, { headers: { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" } });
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
    const visibility: FeedVisibility = body.visibility === "private" ? "private" : "public";
    const mediaLayout = body.mediaLayout === "single" || body.mediaLayout === "split" ? body.mediaLayout : "auto";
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

    // BLIN9 supports Personal Accounts only. Legacy company records remain readable,
    // but new company publishing is disabled.
    if (publisherType !== "personal") {
      return NextResponse.json(
        { error: "BLIN9 supports Personal Accounts only." },
        { status: 403 }
      );
    }

    const validDestinations = ["public"];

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

    await client.query(
      `INSERT INTO user_account_settings (user_id, active_account_type, active_company_id)
       VALUES ($1, 'personal', NULL)
       ON CONFLICT (user_id) DO UPDATE
       SET active_account_type = 'personal', active_company_id = NULL, updated_at = NOW()`,
      [userId],
    );
    const settingsResult = await client.query(
      `SELECT active_account_type, active_company_id
       FROM user_account_settings WHERE user_id = $1 FOR UPDATE`,
      [userId],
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
        media_layout,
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
        $8,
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
        mediaLayout,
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
