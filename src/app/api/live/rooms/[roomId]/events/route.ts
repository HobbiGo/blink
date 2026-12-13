import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ roomId: string }> }
) {
  try {
    const { roomId: rawRoomId } = await context.params;
    const roomId = Number(rawRoomId);
    if (!Number.isInteger(roomId) || roomId <= 0) {
      return NextResponse.json(
        { error: "Invalid roomId." },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const limitParam = Number(searchParams.get("limit") || 50);
    const limit =
      Number.isFinite(limitParam) && limitParam > 0
        ? Math.min(limitParam, 100)
        : 50;

    const roomCheck = await db.query(
      `SELECT id FROM public.blin9_live_rooms WHERE id = $1`,
      [roomId]
    );
    if (roomCheck.rows.length === 0) {
      return NextResponse.json(
        { error: "Live room not found." },
        { status: 404 }
      );
    }

    const result = await db.query(
      `
      SELECT
        e.id,
        e.room_id,
        e.user_id,
        e.event_type,
        e.gift_code,
        e.gift_label,
        e.points,
        e.creator_points,
        e.platform_points,
        e.created_at,
        u.full_name AS user_name,
        u.email AS user_email
      FROM public.blin9_live_events e
      JOIN public.hanz_users u ON u.id = e.user_id
      WHERE e.room_id = $1
      ORDER BY e.created_at DESC
      LIMIT $2
      `,
      [roomId, limit]
    );

    return NextResponse.json({
      success: true,
      events: result.rows,
    });
  } catch (error) {
    console.error("GET /api/live/rooms/[roomId]/events error:", error);
    return NextResponse.json(
      { error: "Unable to load live events." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomId: string }> }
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

    const { roomId: rawRoomId } = await context.params;
    const roomId = Number(rawRoomId);
    if (!Number.isInteger(roomId) || roomId <= 0) {
      return NextResponse.json(
        { error: "Invalid roomId." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const eventType =
      typeof body.eventType === "string" && body.eventType.trim()
        ? body.eventType.trim().slice(0, 32)
        : "gift";
    const giftCode =
      typeof body.giftCode === "string" && body.giftCode.trim()
        ? body.giftCode.trim().slice(0, 64)
        : null;
    const giftLabel =
      typeof body.giftLabel === "string" && body.giftLabel.trim()
        ? body.giftLabel.trim().slice(0, 120)
        : null;

    const points = Math.max(0, Math.floor(Number(body.points || 0)));
    const creatorPoints =
      body.creatorPoints !== undefined
        ? Math.max(0, Math.floor(Number(body.creatorPoints || 0)))
        : points;
    const platformPoints =
      body.platformPoints !== undefined
        ? Math.max(0, Math.floor(Number(body.platformPoints || 0)))
        : 0;

    if (
      !Number.isFinite(points) ||
      !Number.isFinite(creatorPoints) ||
      !Number.isFinite(platformPoints)
    ) {
      return NextResponse.json(
        { error: "Invalid points value." },
        { status: 400 }
      );
    }

    await client.query("BEGIN");

    const roomRes = await client.query(
      `
      SELECT id, status
      FROM public.blin9_live_rooms
      WHERE id = $1
      `,
      [roomId]
    );

    const room = roomRes.rows[0];
    if (!room) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Live room not found." },
        { status: 404 }
      );
    }

    if (room.status !== "live") {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Live room is no longer active." },
        { status: 409 }
      );
    }

    const inserted = await client.query(
      `
      INSERT INTO public.blin9_live_events (
        room_id,
        user_id,
        event_type,
        gift_code,
        gift_label,
        points,
        creator_points,
        platform_points
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
      `,
      [
        roomId,
        userId,
        eventType,
        giftCode,
        giftLabel,
        points,
        creatorPoints,
        platformPoints,
      ]
    );

    const userRes = await client.query(
      `
      SELECT full_name AS user_name, email AS user_email
      FROM public.hanz_users
      WHERE id = $1
      `,
      [userId]
    );

    await client.query("COMMIT");

    return NextResponse.json(
      {
        success: true,
        event: {
          ...inserted.rows[0],
          user_name: userRes.rows[0]?.user_name ?? null,
          user_email: userRes.rows[0]?.user_email ?? null,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("POST /api/live/rooms/[roomId]/events error:", error);
    return NextResponse.json(
      { error: "Unable to record live event." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
