import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function slugifyRoomPart(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status") || "live";
    const status = statusParam === "all" ? "all" : "live";

    const query =
      status === "all"
        ? `
          SELECT
            r.id,
            r.host_id,
            r.title,
            r.room_name,
            r.status,
            r.created_at,
            r.ended_at,
            u.full_name AS host_name,
            u.email AS host_email
          FROM public.blin9_live_rooms r
          JOIN public.hanz_users u ON u.id = r.host_id
          ORDER BY r.created_at DESC
          LIMIT 30
        `
        : `
          SELECT
            r.id,
            r.host_id,
            r.title,
            r.room_name,
            r.status,
            r.created_at,
            r.ended_at,
            u.full_name AS host_name,
            u.email AS host_email
          FROM public.blin9_live_rooms r
          JOIN public.hanz_users u ON u.id = r.host_id
          WHERE r.status = 'live'
          ORDER BY r.created_at DESC
          LIMIT 30
        `;

    const result = await db.query(query);

    return NextResponse.json({
      success: true,
      rooms: result.rows,
    });
  } catch (error) {
    console.error("GET /api/live/rooms error:", error);
    return NextResponse.json(
      { error: "Unable to load live rooms." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    const userId = Number(session?.user?.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const rawTitle = typeof body.title === "string" ? body.title.trim() : "";
    const title = (rawTitle || "BLIN9 Live Stream").slice(0, 160);

    const baseSlug = slugifyRoomPart(title) || "blin9-live";
    const suffix = crypto.randomBytes(4).toString("hex");
    const roomName = `blin9-${userId}-${baseSlug}-${Date.now()}-${suffix}`.slice(
      0,
      160
    );

    const inserted = await db.query(
      `
      INSERT INTO public.blin9_live_rooms (
        host_id,
        title,
        room_name,
        status
      )
      VALUES ($1, $2, $3, 'live')
      RETURNING *
      `,
      [userId, title, roomName]
    );

    const room = inserted.rows[0];

    const hostRes = await db.query(
      `
      SELECT full_name AS host_name, email AS host_email
      FROM public.hanz_users
      WHERE id = $1
      `,
      [userId]
    );

    return NextResponse.json(
      {
        success: true,
        room: {
          ...room,
          host_name: hostRes.rows[0]?.host_name ?? null,
          host_email: hostRes.rows[0]?.host_email ?? null,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/live/rooms error:", error);
    return NextResponse.json(
      { error: "Unable to create live room." },
      { status: 500 }
    );
  }
}
