import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function currentUserId() {
  const session = await auth();
  const id = Number(session?.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function positiveId(value: unknown) {
  const id = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function GET(request: NextRequest) {
  try {
    const userId = await currentUserId();
    if (!userId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const view = request.nextUrl.searchParams.get("view") || "discover";
    const q = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 80);
    if (!["discover", "incoming", "outgoing", "connections"].includes(view)) {
      return NextResponse.json({ error: "Invalid Connect view." }, { status: 400 });
    }

    if (view === "discover") {
      const result = await db.query(
        `SELECT
           p.user_id, p.public_id, p.full_name, p.username, p.avatar_url, p.headline,
           p.country, p.city, p.visibility,
           EXISTS (SELECT 1 FROM feed_follows ff WHERE ff.follower_user_id=$1 AND ff.target_type='personal' AND ff.target_user_id=p.user_id) AS is_following,
           CASE
             WHEN uc.status = 'accepted' THEN 'connected'
             WHEN uc.status = 'pending' AND uc.requester_id = $1 THEN 'sent'
             WHEN uc.status = 'pending' AND uc.recipient_id = $1 THEN 'received'
             ELSE 'none'
           END AS connection_status
         FROM personal_profiles p
         LEFT JOIN user_connections uc
           ON uc.user_low_id = LEAST(p.user_id, $1)
          AND uc.user_high_id = GREATEST(p.user_id, $1)
         WHERE p.user_id <> $1
           AND (
             p.visibility = 'public'
             OR (p.visibility = 'connections' AND uc.status = 'accepted')
           )
           AND (
             $2 = ''
             OR p.full_name ILIKE '%' || $2 || '%'
             OR p.username ILIKE '%' || $2 || '%'
             OR p.headline ILIKE '%' || $2 || '%'
             OR p.city ILIKE '%' || $2 || '%'
             OR p.country ILIKE '%' || $2 || '%'
           )
         ORDER BY
           CASE WHEN uc.status = 'accepted' THEN 0 ELSE 1 END,
           p.full_name ASC NULLS LAST
         LIMIT 40`,
        [userId, q]
      );
      return NextResponse.json({ success: true, people: result.rows });
    }

    if (view === "connections") {
      const result = await db.query(
        `SELECT
           uc.id AS connection_id, uc.status, uc.created_at, uc.responded_at,
           p.user_id, p.public_id, p.full_name, p.username, p.avatar_url, p.headline,
           p.country, p.city,
           EXISTS (SELECT 1 FROM feed_follows ff WHERE ff.follower_user_id = $1 AND ff.target_type = 'personal' AND ff.target_user_id = p.user_id) AS is_following
         FROM user_connections uc
         JOIN personal_profiles p
           ON p.user_id = CASE
             WHEN uc.requester_id = $1 THEN uc.recipient_id
             ELSE uc.requester_id
           END
         WHERE (uc.requester_id = $1 OR uc.recipient_id = $1)
           AND uc.status = 'accepted'
         ORDER BY uc.updated_at DESC
         LIMIT 100`,
        [userId]
      );
      return NextResponse.json({ success: true, people: result.rows });
    }

    const direction = view === "incoming" ? "recipient_id" : "requester_id";
    const otherId = view === "incoming" ? "requester_id" : "recipient_id";
    const result = await db.query(
      `SELECT
         uc.id AS connection_id, uc.status, uc.created_at, uc.responded_at,
         p.user_id, p.full_name, p.username, p.avatar_url, p.headline,
         p.country, p.city
       FROM user_connections uc
       JOIN personal_profiles p ON p.user_id = uc.${otherId}
       WHERE uc.${direction} = $1
         AND uc.status = 'pending'
       ORDER BY uc.updated_at DESC
       LIMIT 100`,
      [userId]
    );
    return NextResponse.json({ success: true, people: result.rows });
  } catch (error) {
    console.error("GET /api/connect:", error);
    return NextResponse.json({ error: "Unable to load Connect." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await currentUserId();
    if (!userId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const targetId = positiveId(body?.targetUserId);
    if (!targetId || targetId === userId) {
      return NextResponse.json({ error: "Choose a valid member." }, { status: 400 });
    }

    const target = await db.query(
      `SELECT user_id FROM personal_profiles
       WHERE user_id = $1 AND visibility <> 'private'`,
      [targetId]
    );
    if (!target.rows[0]) {
      return NextResponse.json({ error: "This profile is unavailable." }, { status: 404 });
    }

    const low = Math.min(userId, targetId);
    const high = Math.max(userId, targetId);
    const existing = await db.query(
      `SELECT id, status, requester_id, recipient_id
       FROM user_connections
       WHERE user_low_id = $1 AND user_high_id = $2
       LIMIT 1`,
      [low, high]
    );

    if (!existing.rows[0]) {
      await db.query(
        `INSERT INTO user_connections
          (user_low_id, user_high_id, requester_id, recipient_id, status)
         VALUES ($1, $2, $3, $4, 'pending')`,
        [low, high, userId, targetId]
      );
    } else if (existing.rows[0].status === "declined") {
      await db.query(
        `UPDATE user_connections
         SET requester_id = $2, recipient_id = $3, status = 'pending',
             responded_at = NULL, updated_at = NOW()
         WHERE id = $1 AND status = 'declined'`,
        [existing.rows[0].id, userId, targetId]
      );
    } else {
      return NextResponse.json(
        { error: existing.rows[0].status === "accepted"
            ? "You are already connected."
            : "A connection request already exists." },
        { status: 409 }
      );
    }

    try {
      await createNotification({
        recipientId: targetId,
        actorId: userId,
        eventType: "connect.request_received",
        title: "New connection request",
        body: "Someone would like to connect with you on BLIN9.",
        actionUrl: "/connect?view=incoming",
        entityType: "connection",
        entityId: String(low) + ":" + String(high),
        idempotencyKey: "connect-request:" + String(low) + ":" + String(high) + ":" + String(Date.now()),
      });
    } catch (notificationError) {
      console.error("Connect request notification:", notificationError);
    }

    return NextResponse.json({ success: true, message: "Connection request sent." }, { status: 201 });
  } catch (error) {
    console.error("POST /api/connect:", error);
    return NextResponse.json({ error: "Unable to send connection request." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const userId = await currentUserId();
    if (!userId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const targetId = positiveId(body?.targetUserId);
    const action = body?.action;
    if (!targetId || targetId === userId || !["accept", "decline"].includes(action)) {
      return NextResponse.json({ error: "Invalid connection response." }, { status: 400 });
    }

    const result = await db.query(
      `UPDATE user_connections
       SET status = $1, responded_at = NOW(), updated_at = NOW()
       WHERE user_low_id = LEAST($2, $3)
         AND user_high_id = GREATEST($2, $3)
         AND recipient_id = $2
         AND requester_id = $3
         AND status = 'pending'
       RETURNING id`,
      [action === "accept" ? "accepted" : "declined", userId, targetId]
    );

    if (!result.rows[0]) {
      return NextResponse.json({ error: "Request not found or already handled." }, { status: 404 });
    }

    if (action === "accept") {
      try {
        await createNotification({
          recipientId: targetId,
          actorId: userId,
          eventType: "connect.request_accepted",
          title: "Connection request accepted",
          body: "Your connection request was accepted.",
          actionUrl: "/connect?view=connections",
          entityType: "connection",
          entityId: String(Math.min(userId, targetId)) + ":" + String(Math.max(userId, targetId)),
          idempotencyKey: "connect-accepted:" + String(Math.min(userId, targetId)) + ":" + String(Math.max(userId, targetId)),
        });
      } catch (notificationError) {
        console.error("Connect accepted notification:", notificationError);
      }
    }

    return NextResponse.json({
      success: true,
      message: action === "accept" ? "Connection accepted." : "Request declined."
    });
  } catch (error) {
    console.error("PATCH /api/connect:", error);
    return NextResponse.json({ error: "Unable to update connection request." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const userId = await currentUserId();
    if (!userId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const targetId = positiveId(request.nextUrl.searchParams.get("targetUserId"));
    const action = request.nextUrl.searchParams.get("action") || "cancel";
    if (!targetId || targetId === userId || !["cancel", "remove"].includes(action)) {
      return NextResponse.json({ error: "Choose a valid member and action." }, { status: 400 });
    }

    const result = action === "remove"
      ? await db.query(
          `DELETE FROM user_connections
           WHERE user_low_id = LEAST($1, $2)
             AND user_high_id = GREATEST($1, $2)
             AND status = 'accepted'
           RETURNING id`,
          [userId, targetId]
        )
      : await db.query(
          `DELETE FROM user_connections
           WHERE user_low_id = LEAST($1, $2)
             AND user_high_id = GREATEST($1, $2)
             AND requester_id = $1
             AND recipient_id = $2
             AND status = 'pending'
           RETURNING id`,
          [userId, targetId]
        );

    if (!result.rows[0]) {
      return NextResponse.json(
        { error: action === "remove" ? "Connection not found." : "Outgoing request not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: action === "remove" ? "Connection removed." : "Request cancelled."
    });
  } catch (error) {
    console.error("DELETE /api/connect:", error);
    return NextResponse.json({ error: "Unable to cancel request." }, { status: 500 });
  }
}
