import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const session = await auth();
  const userId = Number(session?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const publicId = typeof body?.publicId === "string" ? body.publicId.trim().toUpperCase() : "";
  if (!/^BLIN9-P-[A-F0-9]{12}$/.test(publicId)) {
    return NextResponse.json({ error: "Invalid personal BLIN9 ID." }, { status: 400 });
  }

  try {
    const target = await db.query(
      "SELECT user_id FROM personal_profiles WHERE public_id = $1 AND visibility <> 'private' LIMIT 1",
      [publicId],
    );
    const targetId = Number(target.rows[0]?.user_id);
    if (!targetId || targetId === userId) return NextResponse.json({ error: "This profile cannot receive a connection request." }, { status: 404 });

    const low = Math.min(userId, targetId);
    const high = Math.max(userId, targetId);
    const existing = await db.query(
      "SELECT id, status FROM user_connections WHERE user_low_id = $1 AND user_high_id = $2 LIMIT 1",
      [low, high],
    );
    if (existing.rows[0]?.status === "accepted") return NextResponse.json({ error: "You are already connected." }, { status: 409 });
    if (existing.rows[0]?.status === "pending") return NextResponse.json({ error: "A connection request already exists." }, { status: 409 });

    if (existing.rows[0]) {
      await db.query(
        `UPDATE user_connections SET requester_id = $2, recipient_id = $3,
         status = 'pending', responded_at = NULL, updated_at = NOW()
         WHERE id = $1 AND status = 'declined'`,
        [existing.rows[0].id, userId, targetId],
      );
    } else {
      await db.query(
        `INSERT INTO user_connections
         (user_low_id, user_high_id, requester_id, recipient_id, status)
         VALUES ($1, $2, $3, $4, 'pending')`,
        [low, high, userId, targetId],
      );
    }
    return NextResponse.json({ success: true, message: "Personal connection request sent." }, { status: 201 });
  } catch (error) {
    console.error("POST /api/public-connect:", error);
    return NextResponse.json({ error: "Unable to send connection request." }, { status: 500 });
  }
}
