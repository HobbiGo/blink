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
