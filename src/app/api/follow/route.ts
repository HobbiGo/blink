import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function viewerId() {
  const session = await auth();
  const id = Number(session?.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function GET() {
  const userId = await viewerId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  try {
    const result = await db.query(
      `SELECT f.target_type, f.created_at, f.target_user_id, p.public_id, p.full_name AS display_name, p.username, p.avatar_url, p.headline, p.city, p.country, NULL::uuid AS company_id FROM feed_follows f JOIN personal_profiles p ON p.user_id=f.target_user_id WHERE f.follower_user_id=$1 AND f.target_type='personal' UNION ALL SELECT f.target_type, f.created_at, NULL::bigint AS target_user_id, c.public_id, c.company_name AS display_name, c.slug AS username, c.logo_url AS avatar_url, c.industry AS headline, c.city, c.country, c.id AS company_id FROM feed_follows f JOIN companies c ON c.id=f.target_company_id WHERE f.follower_user_id=$1 AND f.target_type='company' ORDER BY created_at DESC LIMIT 200`,
      [userId],
    );
    return NextResponse.json({ success: true, following: result.rows });
  } catch (error) {
    console.error("GET /api/follow:", error);
    return NextResponse.json({ error: "Unable to load followed accounts." }, { status: 500 });
  }
}

async function changeFollow(request: NextRequest, follow: boolean) {
  const userId = await viewerId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const targetType = body?.targetType;
  const publicId = typeof body?.publicId === "string" ? body.publicId.trim().toUpperCase() : "";
  if (!["personal", "company"].includes(targetType) || !/^BLIN9-[PC]-[A-F0-9]{12}$/.test(publicId)) {
    return NextResponse.json({ error: "Choose a valid BLIN9 public identity." }, { status: 400 });
  }

  try {
    if (targetType === "personal") {
      const target = await db.query(
        "SELECT user_id, visibility FROM personal_profiles WHERE public_id = $1 LIMIT 1",
        [publicId],
      );
      const profile = target.rows[0];
      if (!profile || profile.visibility === "private" || Number(profile.user_id) === userId) {
        return NextResponse.json({ error: "This personal profile cannot be followed." }, { status: 404 });
      }
      if (follow) {
        await db.query(
          `INSERT INTO feed_follows (follower_user_id, target_type, target_user_id)
           VALUES ($1, 'personal', $2)
           ON CONFLICT (follower_user_id, target_user_id) WHERE target_type = 'personal'
           DO NOTHING`,
          [userId, profile.user_id],
        );
      } else {
        await db.query(
          "DELETE FROM feed_follows WHERE follower_user_id = $1 AND target_type = 'personal' AND target_user_id = $2",
          [userId, profile.user_id],
        );
      }
    } else {
      const target = await db.query(
        "SELECT id FROM companies WHERE public_id = $1 AND status = 'active' LIMIT 1",
        [publicId],
      );
      if (!target.rows[0]) return NextResponse.json({ error: "Company profile is unavailable." }, { status: 404 });
      if (follow) {
        await db.query(
          `INSERT INTO feed_follows (follower_user_id, target_type, target_company_id)
           VALUES ($1, 'company', $2)
           ON CONFLICT (follower_user_id, target_company_id) WHERE target_type = 'company'
           DO NOTHING`,
          [userId, target.rows[0].id],
        );
      } else {
        await db.query(
          "DELETE FROM feed_follows WHERE follower_user_id = $1 AND target_type = 'company' AND target_company_id = $2",
          [userId, target.rows[0].id],
        );
      }
    }
    return NextResponse.json({ success: true, following: follow, targetType });
  } catch (error) {
    console.error("POST /api/follow:", error);
    return NextResponse.json({ error: "Unable to update Follow status." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  return changeFollow(request, true);
}

export async function DELETE(request: NextRequest) {
  return changeFollow(request, false);
}
