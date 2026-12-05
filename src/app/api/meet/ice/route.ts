import { createHmac } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function currentUserId() {
  const session = await auth();
  const id = Number(session?.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function GET(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const meetingId = request.nextUrl.searchParams.get("meetingId")?.trim() || "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(meetingId)) {
    return NextResponse.json({ error: "Invalid meeting ID." }, { status: 400 });
  }

  try {
    const participant = await db.query(
      `SELECT 1
       FROM blink_meet_participants p
       JOIN blink_meetings m ON m.id = p.meeting_id
       WHERE p.meeting_id = $1
         AND p.user_id = $2
         AND p.left_at IS NULL
         AND p.last_seen_at > NOW() - INTERVAL '45 seconds'
         AND m.status = 'active'
       LIMIT 1`,
      [meetingId, userId],
    );
    if (!participant.rows[0]) {
      return NextResponse.json({ error: "Active meeting participant access is required." }, { status: 403 });
    }

    const iceServers: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];
    const turnUrls = (process.env.BLINK_TURN_URLS || "")
      .split(",")
      .map((url) => url.trim())
      .filter((url) => /^turns?:/i.test(url));
    const sharedSecret = process.env.BLINK_TURN_SHARED_SECRET;

    if (turnUrls.length && sharedSecret) {
      // coturn REST API credentials: username is expiry timestamp + user ID;
      // credential is HMAC-SHA1(username, shared secret), Base64 encoded.
      const expiresAt = Math.floor(Date.now() / 1000) + 60 * 60;
      const username = `${expiresAt}:${userId}`;
      const credential = createHmac("sha1", sharedSecret).update(username).digest("base64");
      iceServers.push({ urls: turnUrls, username, credential });
    }

    return NextResponse.json(
      { iceServers, turnConfigured: iceServers.length > 1 },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("GET /api/meet/ice:", error);
    return NextResponse.json({ error: "Unable to prepare meeting network configuration." }, { status: 500 });
  }
}
