import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    const currentUserId = Number(session?.user?.id || 0);
    const { searchParams } = new URL(request.url);
    const limitParam = Number(searchParams.get("limit") || 20);
    const limit =
      Number.isFinite(limitParam) && limitParam > 0
        ? Math.min(limitParam, 50)
        : 20;

    const result = await db.query(
      `
      SELECT
        p.id,
        p.author_id,
        p.publisher_type,
        p.company_id,
        p.title,
        p.content,
        p.post_type,
        p.status,
        p.moderation_status,
        p.published_at,
        p.created_at,
        p.updated_at,
        u.full_name AS author_name,
        u.email AS author_email,
        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', ma.id,
                'media_type', ma.media_type,
                'mime_type', ma.mime_type,
                'public_url', ma.public_url,
                'width', ma.width,
                'height', ma.height,
                'duration_ms', ma.duration_ms,
                'position', fpm.position
              )
              ORDER BY fpm.position ASC
            )
            FROM public.feed_post_media fpm
            JOIN public.media_assets ma ON ma.id = fpm.media_id
            WHERE fpm.post_id = p.id
          ),
          '[]'::json
        ) AS media,
        (
          SELECT COUNT(*)::int
          FROM public.feed_likes fl
          WHERE fl.post_id = p.id
        ) AS likes_count,
        EXISTS (
          SELECT 1
          FROM public.feed_likes fl
          WHERE fl.post_id = p.id AND fl.user_id = $1
        ) AS liked_by_me,
        (
          SELECT COUNT(*)::int
          FROM public.feed_comments fc
          WHERE fc.post_id = p.id AND fc.status = 'published'
        ) AS comments_count
      FROM public.feed_posts p
      JOIN public.hanz_users u ON u.id = p.author_id
      WHERE p.status = 'published'
        AND p.moderation_status = 'approved'
      ORDER BY p.published_at DESC NULLS LAST, p.created_at DESC
      LIMIT $2
      `,
      [currentUserId, limit]
    );

    return NextResponse.json({
      success: true,
      posts: result.rows,
    });
  } catch (error) {
    console.error("GET /api/feed error:", error);
    return NextResponse.json(
      { error: "Unable to load feed posts." },
      { status: 500 }
    );
  }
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
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const title =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim().slice(0, 200)
        : null;
    const publisherType =
      body.publisherType === "company" ? "company" : "personal";
    const companyId =
      publisherType === "company" &&
      typeof body.companyId === "string" &&
      body.companyId.trim()
        ? body.companyId.trim()
        : null;

    const rawMediaIds: number[] = Array.isArray(body.mediaIds)
      ? Array.from(
          new Set(
            body.mediaIds
              .map((id: unknown) => Number(id))
              .filter((id: number) => Number.isInteger(id) && id > 0)
          )
        )
      : [];

    if (!content && rawMediaIds.length === 0) {
      return NextResponse.json(
        { error: "Content or media is required." },
        { status: 400 }
      );
    }

    await client.query("BEGIN");

    let resolvedPostType: "text" | "image" | "video" = "text";
    let verifiedMedia: Array<{ id: number; media_type: string }> = [];

    if (rawMediaIds.length > 0) {
      const mediaRes = await client.query(
        `
        SELECT id, media_type
        FROM public.media_assets
        WHERE id = ANY($1::bigint[]) AND user_id = $2
        `,
        [rawMediaIds, userId]
      );

      verifiedMedia = mediaRes.rows;
      if (verifiedMedia.length !== rawMediaIds.length) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "One or more media assets were not found for this user." },
          { status: 400 }
        );
      }

      const hasVideo = verifiedMedia.some((m) => m.media_type === "video");
      const hasImage = verifiedMedia.some((m) => m.media_type === "image");
      resolvedPostType = hasVideo ? "video" : hasImage ? "image" : "text";
    }

    const postRes = await client.query(
      `
      INSERT INTO public.feed_posts (
        author_id,
        publisher_type,
        company_id,
        title,
        content,
        post_type,
        status,
        moderation_status,
        published_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, 'published', 'approved', NOW())
      RETURNING *
      `,
      [
        userId,
        publisherType,
        companyId,
        title,
        content || (resolvedPostType === "video" ? "Video post" : "Photo post"),
        resolvedPostType,
      ]
    );

    const post = postRes.rows[0];

    await client.query(
      `
      INSERT INTO public.feed_post_destinations (
        post_id,
        destination_type,
        company_id
      )
      VALUES ($1, $2, $3)
      ON CONFLICT DO NOTHING
      `,
      [post.id, publisherType === "company" ? "company" : "public", companyId]
    );

    for (let i = 0; i < rawMediaIds.length; i++) {
      await client.query(
        `
        INSERT INTO public.feed_post_media (
          post_id,
          media_id,
          position
        )
        VALUES ($1, $2, $3)
        ON CONFLICT (post_id, media_id) DO NOTHING
        `,
        [post.id, rawMediaIds[i], i]
      );
    }

    await client.query("COMMIT");

    return NextResponse.json(
      {
        success: true,
        post,
      },
      { status: 201 }
    );
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("POST /api/feed error:", error);
    return NextResponse.json(
      { error: "Unable to create feed post." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
