import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  const userId = Number(session?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  try {
    const result = await db.query(
      `SELECT
         to_char(date_trunc('month', CURRENT_DATE), 'FMMonth YYYY') AS month_label,
         (SELECT COUNT(*)::int FROM feed_posts p
          WHERE p.author_id = $1 AND p.publisher_type = 'personal'
            AND p.status = 'published' AND p.created_at >= date_trunc('month', CURRENT_DATE)) AS posts,
         (SELECT COUNT(*)::int FROM feed_likes l JOIN feed_posts p ON p.id = l.post_id
          WHERE p.author_id = $1 AND p.publisher_type = 'personal'
            AND l.created_at >= date_trunc('month', CURRENT_DATE)) AS likes,
         (SELECT COUNT(*)::int FROM feed_comments c JOIN feed_posts p ON p.id = c.post_id
          WHERE p.author_id = $1 AND p.publisher_type = 'personal' AND c.status = 'active'
            AND c.created_at >= date_trunc('month', CURRENT_DATE)) AS comments,
         (SELECT COUNT(*)::int FROM feed_shares s JOIN feed_posts p ON p.id = s.post_id
          WHERE p.author_id = $1 AND p.publisher_type = 'personal'
            AND s.created_at >= date_trunc('month', CURRENT_DATE)) AS shares`,
      [userId],
    );
    return NextResponse.json({ success: true, summary: result.rows[0] || { posts: 0, likes: 0, comments: 0, shares: 0 } });
  } catch (error) {
    console.error("GET /api/creator/summary:", error);
    return NextResponse.json({ error: "Unable to load monthly creator summary." }, { status: 500 });
  }
}
