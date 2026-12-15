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

function validPublicId(value: unknown): value is string {
  return typeof value === "string" && /^BLIN9-P-[A-F0-9]{12}$/.test(value.trim().toUpperCase());
}

export async function GET() {
  const userId = await viewerId();
  if (!userId) return NextResponse.json({ success: false, error: "Silakan login terlebih dahulu." }, { status: 401 });

  try {
    const result = await db.query(
      `SELECT f.target_type, f.created_at, f.target_user_id,
              p.public_id, p.full_name AS display_name, p.username,
              p.avatar_url, p.headline, p.city, p.country
       FROM feed_follows f
       JOIN personal_profiles p ON p.user_id = f.target_user_id
       WHERE f.follower_user_id = $1
         AND f.target_type = 'personal'
       ORDER BY f.created_at DESC
       LIMIT 200`,
      [userId],
    );
    return NextResponse.json(
      { success: true, following: result.rows },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("GET /api/follow:", error);
    return NextResponse.json({ success: false, error: "Daftar Following belum dapat dimuat." }, { status: 500 });
  }
}

async function changeFollow(request: NextRequest, follow: boolean) {
  const userId = await viewerId();
  if (!userId) return NextResponse.json({ success: false, error: "Silakan login terlebih dahulu." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const targetType = body?.targetType ?? "personal";
  const publicId = typeof body?.publicId === "string" ? body.publicId.trim().toUpperCase() : "";

  // BLIN9 is a Personal Account social platform. Reject legacy Company targets explicitly.
  if (targetType !== "personal") {
    return NextResponse.json({ success: false, error: "Follow hanya tersedia untuk akun Personal BLIN9." }, { status: 400 });
  }
  if (!validPublicId(publicId)) {
    return NextResponse.json({ success: false, error: "Identitas akun Personal tidak valid." }, { status: 400 });
  }

  try {
    const target = await db.query(
      "SELECT user_id, visibility FROM personal_profiles WHERE public_id = $1 LIMIT 1",
      [publicId],
    );
    const profile = target.rows[0];
    if (!profile || profile.visibility === "private" || Number(profile.user_id) === userId) {
      return NextResponse.json({ success: false, error: "Profil Personal ini tidak dapat diikuti." }, { status: 404 });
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

    return NextResponse.json({ success: true, following: follow, targetType: "personal", publicId });
  } catch (error) {
    console.error(follow ? "POST /api/follow:" : "DELETE /api/follow:", error);
    return NextResponse.json({ success: false, error: "Status Follow belum dapat diperbarui." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  return changeFollow(request, true);
}

export async function DELETE(request: NextRequest) {
  return changeFollow(request, false);
}
