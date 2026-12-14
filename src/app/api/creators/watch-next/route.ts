import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  const session = await auth();
  const userId = Number(session?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) return NextResponse.json({error:"Silakan login."},{status:401});
  try {
    const result = await db.query(`WITH followed AS (
      SELECT target_user_id FROM feed_follows WHERE follower_user_id=$1 AND target_type='personal'
    ), creators AS (
      SELECT r.host_id AS user_id, MAX(r.created_at) AS activity_at, true AS is_live,
        (SELECT id FROM blin9_live_rooms rr WHERE rr.host_id=r.host_id AND rr.status='live' ORDER BY rr.created_at DESC LIMIT 1) AS live_room_id
      FROM blin9_live_rooms r WHERE r.status='live' AND r.host_id<>$1
        AND NOT EXISTS(SELECT 1 FROM followed f WHERE f.target_user_id=r.host_id)
      GROUP BY r.host_id
      UNION ALL
      SELECT p.author_id, MAX(p.published_at), false, NULL::uuid
      FROM feed_posts p WHERE p.status='published' AND p.moderation_status='approved'
        AND p.visibility='public' AND p.author_id<>$1
        AND NOT EXISTS(SELECT 1 FROM followed f WHERE f.target_user_id=p.author_id)
      GROUP BY p.author_id
    )
    SELECT c.user_id, COALESCE(NULLIF(pp.full_name,''),u.name,'BLIN9 Creator') AS creator_name,
      pp.username, pp.avatar_url, BOOL_OR(c.is_live) AS is_live,
      (ARRAY_AGG(c.live_room_id) FILTER(WHERE c.live_room_id IS NOT NULL))[1] AS live_room_id
    FROM creators c JOIN users u ON u.id=c.user_id LEFT JOIN personal_profiles pp ON pp.user_id=c.user_id
    GROUP BY c.user_id,pp.full_name,u.name,pp.username,pp.avatar_url
    ORDER BY BOOL_OR(c.is_live) DESC, MAX(c.activity_at) DESC LIMIT 12`,[userId]);
    return NextResponse.json({creators:result.rows},{headers:{"Cache-Control":"no-store"}});
  } catch (error) { console.error("GET /api/creators/watch-next:",error); return NextResponse.json({error:"Rekomendasi kreator belum tersedia."},{status:503}); }
}
