import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getUserId() {
  const session = await auth();
  const id = Number(session?.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function GET(request: NextRequest) {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const unreadOnly = request.nextUrl.searchParams.get("unread") === "true";
    const rawLimit = Number(request.nextUrl.searchParams.get("limit") || 30);
    const limit = Number.isInteger(rawLimit) ? Math.min(Math.max(rawLimit, 1), 50) : 30;

    const result = await db.query(
      "SELECT id, actor_id, event_type, title, body, action_url, entity_type, entity_id, payload, created_at, read_at FROM notifications WHERE recipient_id = $1 AND ($2::boolean = false OR read_at IS NULL) ORDER BY created_at DESC, id DESC LIMIT $3",
      [userId, unreadOnly, limit]
    );
    const count = await db.query(
      "SELECT COUNT(*)::int AS unread_count FROM notifications WHERE recipient_id = $1 AND read_at IS NULL",
      [userId]
    );
    return NextResponse.json({ success: true, notifications: result.rows, unreadCount: count.rows[0]?.unread_count ?? 0 });
  } catch (error) {
    console.error("GET /api/notifications:", error);
    return NextResponse.json({ error: "Unable to load notifications." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const body = await request.json().catch(() => null);
    const action = body?.action;

    if (action === "read_all") {
      const result = await db.query(
        "UPDATE notifications SET read_at = NOW() WHERE recipient_id = $1 AND read_at IS NULL RETURNING id",
        [userId]
      );
      return NextResponse.json({ success: true, updated: result.rowCount ?? 0 });
    }

    const id = Number(body?.id);
    if (!Number.isSafeInteger(id) || id <= 0 || !["read", "unread"].includes(action)) {
      return NextResponse.json({ error: "Invalid notification action." }, { status: 400 });
    }
    const result = await db.query(
      "UPDATE notifications SET read_at = CASE WHEN $3 = 'read' THEN COALESCE(read_at, NOW()) ELSE NULL END WHERE id = $1 AND recipient_id = $2 RETURNING id, read_at",
      [id, userId, action]
    );
    if (!result.rows[0]) return NextResponse.json({ error: "Notification not found." }, { status: 404 });
    return NextResponse.json({ success: true, notification: result.rows[0] });
  } catch (error) {
    console.error("PATCH /api/notifications:", error);
    return NextResponse.json({ error: "Unable to update notification." }, { status: 500 });
  }
}
