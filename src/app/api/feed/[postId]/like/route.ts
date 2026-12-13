import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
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

    const existingLike = await client.query(
      `
      SELECT id
      FROM public.feed_likes
      WHERE post_id = $1 AND user_id = $2
      `,
      [postId, userId]
    );

    let liked = false;
    if (existingLike.rows.length > 0) {
      await client.query(
        `
        DELETE FROM public.feed_likes
        WHERE post_id = $1 AND user_id = $2
        `,
        [postId, userId]
      );
      liked = false;
    } else {
      await client.query(
        `
        INSERT INTO public.feed_likes (post_id, user_id)
        VALUES ($1, $2)
        ON CONFLICT (post_id, user_id) DO NOTHING
        `,
        [postId, userId]
      );
      liked = true;
    }

    const countRes = await client.query(
      `
      SELECT COUNT(*)::int AS likes_count
      FROM public.feed_likes
      WHERE post_id = $1
      `,
      [postId]
    );

    await client.query("COMMIT");

    return NextResponse.json({
      success: true,
      postId,
      liked,
      likesCount: countRes.rows[0]?.likes_count ?? 0,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("POST /api/feed/[postId]/like error:", error);
    return NextResponse.json(
      { error: "Unable to toggle like." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
