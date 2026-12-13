import { NextRequest, NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function currentUser() {
  const session = await auth();
  const id = Number(session?.user?.id);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return { id, name: String(session?.user?.name || "BLIN9 Creator").slice(0, 80) };
}

function liveKitConfig() {
  const url = process.env.LIVEKIT_URL;
  const key = process.env.LIVEKIT_API_KEY;
  const secret = process.env.LIVEKIT_API_SECRET;
  if (!url || !key || !secret) return null;
  if (!/^wss:\/\//i.test(url)) return null;
  return { url, key, secret };
}

async function issueToken(roomName: string, user: { id: number; name: string }, host: boolean) {
  const config = liveKitConfig();
  if (!config) throw new Error("LiveKit belum dikonfigurasi di environment Preview.");
  const token = new AccessToken(config.key, config.secret, {
    identity: String(user.id),
    name: user.name,
    ttl: "1h",
  });
  token.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: host,
    canSubscribe: true,
    canPublishData: true,
  });
  return { serverUrl: config.url, token: await token.toJwt() };
}

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Silakan login untuk melihat Live." }, { status: 401 });
  try {
    await db.query(
      `UPDATE blin9_live_rooms SET status = 'ended', ended_at = NOW() WHERE status = 'starting' AND created_at < NOW() - INTERVAL '10 minutes'`
    );
    const result = await db.query(
      `SELECT r.id, r.title, r.room_name, r.created_at,
              COALESCE(p.full_name, u.name, 'BLIN9 Creator') AS host_name,
              p.avatar_url AS host_avatar
       FROM blin9_live_rooms r
       JOIN users u ON u.id = r.host_id
       LEFT JOIN personal_profiles p ON p.user_id = r.host_id
       WHERE r.status = 'live'
       ORDER BY r.created_at DESC
       LIMIT 100`
    );
    return NextResponse.json({ rooms: result.rows }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/live:", error);
    return NextResponse.json({ error: "Modul Live belum siap. Pastikan migrasi Live Preview sudah diterapkan." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Silakan login terlebih dahulu." }, { status: 401 });
  if (!liveKitConfig()) {
    return NextResponse.json({ error: "LiveKit belum aktif. Tambahkan LIVEKIT_URL, LIVEKIT_API_KEY, dan LIVEKIT_API_SECRET pada environment Preview." }, { status: 503 });
  }

  let body: { action?: string; id?: string; title?: string };
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  try {
    if (body.action === "start") {
      const title = typeof body.title === "string" ? body.title.trim().slice(0, 120) : "";
      if (!title) return NextResponse.json({ error: "Judul Live wajib diisi." }, { status: 400 });
      const roomName = `blin9-${crypto.randomUUID()}`;
      const created = await db.query(
        `INSERT INTO blin9_live_rooms (host_id, title, room_name, status)
         VALUES ($1, $2, $3, 'starting')
         RETURNING id, title, room_name`,
        [user.id, title, roomName],
      );
      const room = created.rows[0];
      const credentials = await issueToken(room.room_name, user, true);
      return NextResponse.json({ room: { id: room.id, title: room.title, host_name: user.name }, ...credentials }, { status: 201 });
    }

    if (body.action === "activate" && typeof body.id === "string") {
      const activated = await db.query(
        `UPDATE blin9_live_rooms SET status = 'live' WHERE id = $1 AND host_id = $2 AND status = 'starting' RETURNING id`,
        [body.id, user.id],
      );
      if (!activated.rows[0]) return NextResponse.json({ error: "Siaran tidak dapat diaktifkan atau sudah berakhir." }, { status: 409 });
      return NextResponse.json({ success: true });
    }

    if (body.action === "join" && typeof body.id === "string") {
      const result = await db.query(
        `SELECT id, title, room_name, host_id FROM blin9_live_rooms
         WHERE id = $1 AND status = 'live' LIMIT 1`,
        [body.id],
      );
      const room = result.rows[0];
      if (!room) return NextResponse.json({ error: "Siaran ini sudah berakhir." }, { status: 404 });
      const credentials = await issueToken(room.room_name, user, Number(room.host_id) === user.id);
      return NextResponse.json({ room: { id: room.id, title: room.title }, ...credentials });
    }

    if (body.action === "end" && typeof body.id === "string") {
      const ended = await db.query(
        `UPDATE blin9_live_rooms SET status = 'ended', ended_at = NOW()
         WHERE id = $1 AND host_id = $2 AND status = 'live'
         RETURNING room_name`,
        [body.id, user.id],
      );
      if (!ended.rows[0]) return NextResponse.json({ error: "Hanya host yang dapat mengakhiri siaran aktif." }, { status: 403 });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Aksi Live tidak dikenal." }, { status: 400 });
  } catch (error) {
    console.error("POST /api/live:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Tidak dapat memproses Live." }, { status: 500 });
  }
}
