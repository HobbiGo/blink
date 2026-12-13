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
      `SELECT id, status FROM public.blin9_live_rooms WHERE id = $1`,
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
        m.id,
        m.room_id,
        m.user_id,
        m.message,
        m.created_at,
        u.full_name AS user_name,
        u.email AS user_email
      FROM public.blin9_live_chat_messages m
      JOIN public.hanz_users u ON u.id = m.user_id
      WHERE m.room_id = $1
      ORDER BY m.created_at ASC
      LIMIT $2
      `,
      [roomId, limit]
    );

    return NextResponse.json({
      success: true,
      messages: result.rows,
    });
  } catch (error) {
    console.error("GET /api/live/rooms/[roomId]/chat error:", error);
    return NextResponse.json(
      { error: "Unable to load live chat messages." },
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
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (!message) {
      return NextResponse.json(
        { error: "Message is required." },
        { status: 400 }
      );
    }

    if (message.length > 1000) {
      return NextResponse.json(
        { error: "Message is too long (max 1000 characters)." },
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
      INSERT INTO public.blin9_live_chat_messages (
        room_id,
        user_id,
        message
      )
      VALUES ($1, $2, $3)
      RETURNING *
      `,
      [roomId, userId, message]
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
        message: {
          ...inserted.rows[0],
          user_name: userRes.rows[0]?.user_name ?? null,
          user_email: userRes.rows[0]?.user_email ?? null,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("POST /api/live/rooms/[roomId]/chat error:", error);
    return NextResponse.json(
      { error: "Unable to send live chat message." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
