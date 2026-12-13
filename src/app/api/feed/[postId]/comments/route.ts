import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ postId: string }> }
) {
  try {
    const { postId: rawPostId } = await context.params;
    const postId = Number(rawPostId);
    if (!Number.isInteger(postId) || postId <= 0) {
      return NextResponse.json(
        { error: "Invalid postId." },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const limitParam = Number(searchParams.get("limit") || 50);
    const limit =
      Number.isFinite(limitParam) && limitParam > 0
        ? Math.min(limitParam, 100)
        : 50;

    const result = await db.query(
      `
      SELECT
        fc.id,
        fc.post_id,
        fc.author_id,
        fc.parent_id,
        fc.content,
        fc.status,
        fc.created_at,
        fc.updated_at,
        u.full_name AS author_name,
        u.email AS author_email
      FROM public.feed_comments fc
      JOIN public.hanz_users u ON u.id = fc.author_id
      WHERE fc.post_id = $1
        AND fc.status = 'published'
      ORDER BY fc.created_at ASC
      LIMIT $2
      `,
      [postId, limit]
    );

    return NextResponse.json({
      success: true,
      comments: result.rows,
    });
  } catch (error) {
    console.error("GET /api/feed/[postId]/comments error:", error);
    return NextResponse.json(
      { error: "Unable to load comments." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ postId: string }> }
) {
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

    const { postId: rawPostId } = await context.params;
    const postId = Number(rawPostId);
    if (!Number.isInteger(postId) || postId <= 0) {
      return NextResponse.json(
        { error: "Invalid postId." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const rawParentId = body.parentId;
    const parentId =
      rawParentId !== undefined && rawParentId !== null && rawParentId !== ""
        ? Number(rawParentId)
        : null;

    if (!content) {
      return NextResponse.json(
        { error: "Comment content is required." },
        { status: 400 }
      );
    }

    if (content.length > 2000) {
      return NextResponse.json(
        { error: "Comment is too long (max 2000 characters)." },
        { status: 400 }
      );
    }

    if (parentId !== null && (!Number.isInteger(parentId) || parentId <= 0)) {
      return NextResponse.json(
        { error: "Invalid parentId." },
        { status: 400 }
      );
    }

    await client.query("BEGIN");

    const postCheck = await client.query(
      `SELECT id FROM public.feed_posts WHERE id = $1`,
      [postId]
    );
    if (postCheck.rows.length === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Post not found." },
        { status: 404 }
      );
    }

    if (parentId !== null) {
      const parentCheck = await client.query(
        `
        SELECT id
        FROM public.feed_comments
        WHERE id = $1 AND post_id = $2
        `,
        [parentId, postId]
      );
      if (parentCheck.rows.length === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Parent comment not found on this post." },
          { status: 400 }
        );
      }
    }

    const inserted = await client.query(
      `
      INSERT INTO public.feed_comments (
        post_id,
        author_id,
        parent_id,
        content,
        status
      )
      VALUES ($1, $2, $3, $4, 'published')
      RETURNING *
      `,
      [postId, userId, parentId, content]
    );

    const commentRow = inserted.rows[0];

    const authorRes = await client.query(
      `
      SELECT full_name AS author_name, email AS author_email
      FROM public.hanz_users
      WHERE id = $1
      `,
      [userId]
    );

    const countRes = await client.query(
      `
      SELECT COUNT(*)::int AS comments_count
      FROM public.feed_comments
      WHERE post_id = $1 AND status = 'published'
      `,
      [postId]
    );

    await client.query("COMMIT");

    return NextResponse.json(
      {
        success: true,
        comment: {
          ...commentRow,
          author_name: authorRes.rows[0]?.author_name ?? null,
          author_email: authorRes.rows[0]?.author_email ?? null,
        },
        commentsCount: countRes.rows[0]?.comments_count ?? 0,
      },
      { status: 201 }
    );
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("POST /api/feed/[postId]/comments error:", error);
    return NextResponse.json(
      { error: "Unable to create comment." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
