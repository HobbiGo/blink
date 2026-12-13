import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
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

    await client.query("BEGIN");

    const roomRes = await client.query(
      `
      SELECT id, host_id, status, ended_at
      FROM public.blin9_live_rooms
      WHERE id = $1
      FOR UPDATE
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

    if (Number(room.host_id) !== userId) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Only the room host can end this live stream." },
        { status: 403 }
      );
    }

    if (room.status === "ended") {
      await client.query("COMMIT");
      return NextResponse.json({
        success: true,
        room,
      });
    }

    const updated = await client.query(
      `
      UPDATE public.blin9_live_rooms
      SET status = 'ended',
          ended_at = COALESCE(ended_at, NOW())
      WHERE id = $1
      RETURNING *
      `,
      [roomId]
    );

    await client.query("COMMIT");

    return NextResponse.json({
      success: true,
      room: updated.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("POST /api/live/rooms/[roomId]/end error:", error);
    return NextResponse.json(
      { error: "Unable to end live room." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
