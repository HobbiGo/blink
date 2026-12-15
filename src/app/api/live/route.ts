import { NextRequest, NextResponse } from "next/server";
import { AccessToken, RoomServiceClient } from "livekit-server-sdk";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type User = { id: number; name: string };
const GIFTS: Record<string, { label: string; points: number }> = {
  rose: { label: "Rose", points: 10 },
  star: { label: "Star", points: 50 },
  spark: { label: "Spark", points: 50 },
  crown: { label: "Crown", points: 200 },
};

async function currentUser(): Promise<User | null> {
  const session = await auth();
  const id = Number(session?.user?.id);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return { id, name: String(session?.user?.name || "BLIN9 Member").slice(0, 80) };
}

function liveKitConfig() {
  const url = process.env.LIVEKIT_URL;
  const key = process.env.LIVEKIT_API_KEY;
  const secret = process.env.LIVEKIT_API_SECRET;
  if (!url || !key || !secret || !/^wss:\/\//i.test(url)) return null;
  return { url, key, secret };
}

function roomService() {
  const config = liveKitConfig();
  if (!config) return null;

  // LiveKit client connections use wss://, while the server-side RoomServiceClient
  // requires the HTTPS API host. Keep the original WSS URL for browser tokens.
  const apiHost = config.url.replace(/^wss:\/\//i, "https://");
  return new RoomServiceClient(apiHost, config.key, config.secret);
}

async function issueToken(roomName: string, user: User, host: boolean) {
  const config = liveKitConfig();
  if (!config) throw new Error("LiveKit belum dikonfigurasi di environment Preview.");
  const token = new AccessToken(config.key, config.secret, {
    identity: String(user.id),
    name: user.name,
    ttl: "1h",
  });
  token.addGrant({ roomJoin: true, room: roomName, canPublish: host, canSubscribe: true, canPublishData: true });
  return { serverUrl: config.url, token: await token.toJwt() };
}

export async function GET(request: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Silakan login untuk melihat Live." }, { status: 401 });
  const roomId = request.nextUrl.searchParams.get("id");
  try {
    await db.query(
      `UPDATE blin9_live_rooms SET status = 'ended', ended_at = NOW()
       WHERE status = 'starting' AND created_at < NOW() - INTERVAL '10 minutes'`
    );
    if (!roomId) {
      const result = await db.query(
        `SELECT r.id, r.title, r.room_name, r.host_id, r.created_at,
                COALESCE(p.full_name, u.name, 'BLIN9 Creator') AS host_name,
                p.avatar_url AS host_avatar
         FROM blin9_live_rooms r
         JOIN users u ON u.id = r.host_id
         LEFT JOIN personal_profiles p ON p.user_id = r.host_id
         WHERE r.status = 'live' ORDER BY r.created_at DESC LIMIT 100`
      );
      return NextResponse.json({ rooms: result.rows }, { headers: { "Cache-Control": "no-store" } });
    }

    const found = await db.query(
      `SELECT id, room_name, host_id FROM blin9_live_rooms WHERE id = $1 AND status = 'live' LIMIT 1`,
      [roomId],
    );
    const room = found.rows[0];
    if (!room) return NextResponse.json({ error: "Siaran ini sudah berakhir." }, { status: 404 });

    const [chat, totals, followState, gifts] = await Promise.all([
      db.query(
        `SELECT m.id, m.message, m.created_at, m.user_id,
                COALESCE(p.full_name, u.name, 'BLIN9 Member') AS sender_name
         FROM blin9_live_chat_messages m
         JOIN users u ON u.id = m.user_id
         LEFT JOIN personal_profiles p ON p.user_id = m.user_id
         WHERE m.room_id = $1 ORDER BY m.created_at DESC LIMIT 60`,
        [roomId],
      ),
      db.query(
        `SELECT
          COUNT(*) FILTER (WHERE event_type = 'like')::int AS likes,
          COUNT(*) FILTER (WHERE event_type = 'love')::int AS loves,
          COUNT(*) FILTER (WHERE event_type = 'gift')::int AS gift_count,
          COALESCE(SUM(points) FILTER (WHERE event_type = 'gift'), 0)::int AS gift_points,
          COALESCE(SUM(creator_points) FILTER (WHERE event_type = 'gift'), 0)::int AS creator_points,
          COALESCE(SUM(platform_points) FILTER (WHERE event_type = 'gift'), 0)::int AS platform_points
         FROM blin9_live_events WHERE room_id = $1`,
        [roomId],
      ),
      db.query(
        `SELECT EXISTS (
           SELECT 1 FROM feed_follows
           WHERE follower_user_id = $1 AND target_type = 'personal' AND target_user_id = $2
         ) AS viewer_follows`,
        [user.id, room.host_id],
      ),
      db.query(
        `SELECT e.id, e.gift_label, e.points, e.creator_points, e.created_at,
                COALESCE(p.full_name, u.name, 'BLIN9 Member') AS sender_name
         FROM blin9_live_events e JOIN users u ON u.id = e.user_id
         LEFT JOIN personal_profiles p ON p.user_id = e.user_id
         WHERE e.room_id = $1 AND e.event_type = 'gift'
         ORDER BY e.created_at DESC LIMIT 12`,
        [roomId],
      ),
    ]);

    let participants: { identity: string; name?: string }[] = [];
    try {
      const service = roomService();
      if (service) participants = await service.listParticipants(room.room_name);
    } catch (error) {
      console.warn("LiveKit participant count unavailable:", error);
    }
    const audience = participants.filter((participant) => participant.identity !== String(room.host_id));
    return NextResponse.json({
      chat: chat.rows.reverse(),
      stats: totals.rows[0] || {},
      gifts: gifts.rows,
      viewerCount: audience.length,
      viewers: audience.slice(0, 30).map((participant) => participant.name || participant.identity),
      viewerFollows: Boolean(followState.rows[0]?.viewer_follows),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/live:", error);
    return NextResponse.json({ error: "Data Live belum dapat dimuat." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Silakan login terlebih dahulu." }, { status: 401 });
  if (!liveKitConfig()) return NextResponse.json({ error: "LiveKit belum aktif di environment Preview." }, { status: 503 });

  let body: { action?: string; id?: string; title?: string; message?: string; reaction?: string; gift?: string };
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  try {
    if (body.action === "start") {
      const title = typeof body.title === "string" ? body.title.trim().slice(0, 120) : "";
      if (!title) return NextResponse.json({ error: "Judul Live wajib diisi." }, { status: 400 });
      const roomName = `blin9-${crypto.randomUUID()}`;
      // Issue credentials before persisting the room so a token/config failure
      // cannot leave an orphaned "starting" room in the Live directory.
      const credentials = await issueToken(roomName, user, true);
      const created = await db.query(
        `INSERT INTO blin9_live_rooms (host_id, title, room_name, status)
         VALUES ($1, $2, $3, 'starting') RETURNING id, title, room_name`,
        [user.id, title, roomName],
      );
      const room = created.rows[0];
      return NextResponse.json({ room: { id: room.id, title: room.title, host_name: user.name }, ...credentials }, { status: 201 });
    }

    if (body.action === "activate" && typeof body.id === "string") {
      const activated = await db.query(
        `UPDATE blin9_live_rooms SET status = 'live' WHERE id = $1 AND host_id = $2 AND status = 'starting' RETURNING id`,
        [body.id, user.id],
      );
      if (!activated.rows[0]) return NextResponse.json({ error: "Siaran tidak dapat diaktifkan." }, { status: 409 });
      return NextResponse.json({ success: true });
    }

    if (body.action === "join" && typeof body.id === "string") {
      const result = await db.query(
        `SELECT id, title, room_name, host_id FROM blin9_live_rooms WHERE id = $1 AND status = 'live' LIMIT 1`,
        [body.id],
      );
      const room = result.rows[0];
      if (!room) return NextResponse.json({ error: "Siaran ini sudah berakhir." }, { status: 404 });
      const credentials = await issueToken(room.room_name, user, Number(room.host_id) === user.id);
      return NextResponse.json({ room: { id: room.id, title: room.title, host_id: Number(room.host_id) }, ...credentials });
    }

    if (body.action === "end" && typeof body.id === "string") {
      const ended = await db.query(
        `UPDATE blin9_live_rooms SET status = 'ended', ended_at = NOW()
         WHERE id = $1 AND host_id = $2 AND status IN ('starting','live') RETURNING id, room_name`,
        [body.id, user.id],
      );
      if (!ended.rows[0]) return NextResponse.json({ error: "Hanya host yang dapat mengakhiri siaran." }, { status: 403 });
      // Close the actual LiveKit room as well as the application record.
      // Keep the database state authoritative if LiveKit is temporarily unavailable.
      try {
        await roomService()?.deleteRoom(ended.rows[0].room_name);
      } catch (cleanupError) {
        console.warn("LiveKit room cleanup deferred:", cleanupError);
      }
      return NextResponse.json({ success: true });
    }

    if (!body.id) return NextResponse.json({ error: "Room Live tidak ditemukan." }, { status: 400 });
    const active = await db.query(
      `SELECT id FROM blin9_live_rooms WHERE id = $1 AND status = 'live' LIMIT 1`,
      [body.id],
    );
    if (!active.rows[0]) return NextResponse.json({ error: "Siaran sudah berakhir." }, { status: 404 });

    if (body.action === "chat") {
      const message = typeof body.message === "string" ? body.message.trim().slice(0, 500) : "";
      if (!message) return NextResponse.json({ error: "Pesan tidak boleh kosong." }, { status: 400 });
      const saved = await db.query(
        `INSERT INTO blin9_live_chat_messages (room_id, user_id, message)
         VALUES ($1, $2, $3) RETURNING id, message, created_at`,
        [body.id, user.id, message],
      );
      return NextResponse.json({ message: { ...saved.rows[0], sender_name: user.name } }, { status: 201 });
    }

    if (body.action === "reaction" && (body.reaction === "like" || body.reaction === "love")) {
      await db.query(
        `INSERT INTO blin9_live_events (room_id, user_id, event_type) VALUES ($1, $2, $3)`,
        [body.id, user.id, body.reaction],
      );
      return NextResponse.json({ success: true });
    }

    if (body.action === "gift" && typeof body.gift === "string" && GIFTS[body.gift]) {
      const gift = GIFTS[body.gift];
      const creatorPoints = Math.floor(gift.points * 0.7);
      const platformPoints = gift.points - creatorPoints;
      await db.query(
        `INSERT INTO blin9_live_events
         (room_id, user_id, event_type, gift_code, gift_label, points, creator_points, platform_points)
         VALUES ($1, $2, 'gift', $3, $4, $5, $6, $7)`,
        [body.id, user.id, body.gift, gift.label, gift.points, creatorPoints, platformPoints],
      );
      return NextResponse.json({ success: true, gift: gift.label, points: gift.points, creatorPoints, platformPoints }, { status: 201 });
    }

    return NextResponse.json({ error: "Aksi Live tidak dikenal." }, { status: 400 });
  } catch (error) {
    console.error("POST /api/live:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Tidak dapat memproses Live." }, { status: 500 });
  }
}
