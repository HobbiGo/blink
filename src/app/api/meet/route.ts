import { randomUUID } from "node:crypto";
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

function clean(value: unknown, maxLength = 200) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function validId(value: unknown) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function isActiveParticipant(meetingId: string, userId: number) {
  const result = await db.query(
    `SELECT 1
     FROM blink_meet_participants p
     JOIN blink_meetings m ON m.id = p.meeting_id
     WHERE p.meeting_id = $1
       AND p.user_id = $2
       AND p.left_at IS NULL
       AND m.status = 'active'
     LIMIT 1`,
    [meetingId, userId],
  );
  return Boolean(result.rows[0]);
}

async function notifyMeetingEnded(meetingId: string, actorId: number) {
  try {
    const participants = await db.query(
      "SELECT user_id FROM blink_meet_participants WHERE meeting_id=$1 AND user_id<>$2",
      [meetingId, actorId],
    );
    await Promise.all(participants.rows.map(async (row: { user_id: number }) => {
      try {
        await createNotification({
          recipientId: Number(row.user_id), actorId,
          eventType: "meet.ended",
          title: "Meeting ended",
          body: "The host ended the BLINK meeting.",
          actionUrl: "/meet",
          entityType: "meeting", entityId: meetingId,
          idempotencyKey: "meet-ended:" + meetingId + ":" + row.user_id,
        });
      } catch (error) { console.error("Meet end notification:", error); }
    }));
  } catch (error) { console.error("Meet end notification lookup:", error); }
}

export async function GET(request: NextRequest) {
  try {
    const userId = await currentUserId();
    if (!userId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const meetingId = clean(request.nextUrl.searchParams.get("id"), 64);
    if (!validId(meetingId)) {
      return NextResponse.json({ error: "Invalid meeting ID." }, { status: 400 });
    }

    if (!(await isActiveParticipant(meetingId, userId))) {
      return NextResponse.json({ error: "Meeting ended or access denied." }, { status: 410 });
    }

    await db.query(
      `UPDATE blink_meet_participants
       SET last_seen_at = NOW()
       WHERE meeting_id = $1 AND user_id = $2 AND left_at IS NULL`,
      [meetingId, userId],
    );

    const participants = await db.query(
      `SELECT user_id, display_name, is_host
       FROM blink_meet_participants
       WHERE meeting_id = $1
         AND left_at IS NULL
         AND last_seen_at > NOW() - INTERVAL '45 seconds'
       ORDER BY joined_at ASC`,
      [meetingId],
    );

    const rawAfter = Number(request.nextUrl.searchParams.get("after") || 0);
    const after = Number.isSafeInteger(rawAfter) && rawAfter > 0 ? rawAfter : 0;
    const signals = await db.query(
      `SELECT id, from_user_id, signal_type, payload
       FROM blink_meet_signals
       WHERE meeting_id = $1 AND to_user_id = $2 AND id > $3
       ORDER BY id
       LIMIT 100`,
      [meetingId, userId, after],
    );

    const rawMessageAfter = Number(request.nextUrl.searchParams.get("afterMessageId") || 0);
    const messageAfter = Number.isSafeInteger(rawMessageAfter) && rawMessageAfter > 0 ? rawMessageAfter : 0;
    const messages = await db.query(
      `SELECT msg.id, msg.user_id, p.display_name, msg.message_text, msg.created_at
       FROM blink_meet_messages msg
       JOIN blink_meet_participants p
         ON p.meeting_id = msg.meeting_id AND p.user_id = msg.user_id
       WHERE msg.meeting_id = $1 AND msg.id > $2
       ORDER BY msg.id ASC
       LIMIT 100`,
      [meetingId, messageAfter],
    );

    return NextResponse.json({
      participants: participants.rows,
      signals: signals.rows,
      messages: messages.rows,
      nextAfter: signals.rows.length ? Number(signals.rows[signals.rows.length - 1].id) : after,
      nextMessageAfter: messages.rows.length ? Number(messages.rows[messages.rows.length - 1].id) : messageAfter,
    });
  } catch (error) {
    console.error("GET /api/meet:", error);
    return NextResponse.json({ error: "Meet service unavailable." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const action = clean(body.action, 20);

  try {
    if (action === "create") {
      const meetingId = randomUUID();
      const joinCode = randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase();
      const title = clean(body.title, 120) || "BLINK Meeting";
      const displayName = clean(body.displayName, 80) || "BLINK Member";
      const client = await db.connect();

      try {
        await client.query("BEGIN");
        await client.query(
          `INSERT INTO blink_meetings (id, host_id, title, join_code)
           VALUES ($1, $2, $3, $4)`,
          [meetingId, userId, title, joinCode],
        );
        await client.query(
          `INSERT INTO blink_meet_participants
             (meeting_id, user_id, display_name, is_host)
           VALUES ($1, $2, $3, TRUE)`,
          [meetingId, userId, displayName],
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }

      return NextResponse.json(
        { meeting: { id: meetingId, title, joinCode, hostId: userId } },
        { status: 201 },
      );
    }

    if (action === "join") {
      const joinCode = clean(body.joinCode, 20).toUpperCase();
      const displayName = clean(body.displayName, 80) || "BLINK Member";
      if (!/^[A-Z0-9]{10}$/.test(joinCode)) {
        return NextResponse.json({ error: "Enter a valid 10-character meeting code." }, { status: 400 });
      }

      const client = await db.connect();
      let meeting: { id: string; title: string; host_id: number } | undefined;

      try {
        await client.query("BEGIN");
        const found = await client.query(
          `SELECT id, title, host_id
           FROM blink_meetings
           WHERE join_code = $1 AND status = 'active'
           FOR UPDATE`,
          [joinCode],
        );
        meeting = found.rows[0];

        if (!meeting) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "Meeting code is invalid or the meeting has ended." }, { status: 404 });
        }

        const existing = await client.query(
          `SELECT 1 FROM blink_meet_participants
           WHERE meeting_id = $1 AND user_id = $2 AND left_at IS NULL`,
          [meeting.id, userId],
        );

        const count = await client.query(
          `SELECT COUNT(*)::int AS total
           FROM blink_meet_participants
           WHERE meeting_id = $1
             AND left_at IS NULL
             AND last_seen_at > NOW() - INTERVAL '45 seconds'`,
          [meeting.id],
        );

        if (!existing.rows[0] && Number(count.rows[0].total) >= 10) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "Meeting is full (maximum 10 participants, including the host)." }, { status: 409 });
        }

        await client.query(
          `INSERT INTO blink_meet_participants
             (meeting_id, user_id, display_name, is_host, left_at, last_seen_at)
           VALUES ($1, $2, $3, FALSE, NULL, NOW())
           ON CONFLICT (meeting_id, user_id)
           DO UPDATE SET display_name = EXCLUDED.display_name,
                         left_at = NULL,
                         last_seen_at = NOW()`,
          [meeting.id, userId, displayName],
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }

      if (!meeting) {
        return NextResponse.json({ error: "Meeting not found." }, { status: 404 });
      }

      if (Number(meeting.host_id) !== userId) {
        try {
          await createNotification({
            recipientId: Number(meeting.host_id),
            actorId: userId,
            eventType: "meet.participant_joined",
            title: "A participant joined your meeting",
            body: displayName + " joined " + meeting.title + ".",
            actionUrl: "/meet",
            entityType: "meeting",
            entityId: meeting.id,
            idempotencyKey: "meet-join:" + meeting.id + ":" + userId,
          });
        } catch (notificationError) {
          console.error("Meet participant notification:", notificationError);
        }
      }

      return NextResponse.json({
        meeting: { id: meeting.id, title: meeting.title, hostId: Number(meeting.host_id) },
        participant: { userId },
      });
    }

    const meetingId = clean(body.meetingId, 64);
    if (!validId(meetingId)) {
      return NextResponse.json({ error: "Invalid meeting ID." }, { status: 400 });
    }

    if (action === "leave") {
      const client = await db.connect();
      try {
        await client.query("BEGIN");
        const participant = await client.query(
          `SELECT m.status AS meeting_status, p.is_host
           FROM blink_meetings m
           JOIN blink_meet_participants p ON p.meeting_id = m.id
           WHERE m.id = $1 AND p.user_id = $2
           FOR UPDATE OF m, p`,
          [meetingId, userId],
        );

        if (!participant.rows[0]) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "Meeting participant not found." }, { status: 404 });
        }

        if (participant.rows[0].is_host && participant.rows[0].meeting_status === "active") {
          await client.query(
            `UPDATE blink_meetings
             SET status = 'ended', ended_at = NOW()
             WHERE id = $1 AND status = 'active'`,
            [meetingId],
          );
          await client.query(
            `UPDATE blink_meet_participants
             SET left_at = COALESCE(left_at, NOW())
             WHERE meeting_id = $1`,
            [meetingId],
          );
          await client.query("DELETE FROM blink_meet_signals WHERE meeting_id = $1", [meetingId]);
        } else {
          await client.query(
            `UPDATE blink_meet_participants
             SET left_at = COALESCE(left_at, NOW())
             WHERE meeting_id = $1 AND user_id = $2`,
            [meetingId, userId],
          );
          await client.query(
            "DELETE FROM blink_meet_signals WHERE meeting_id = $1 AND (from_user_id = $2 OR to_user_id = $2)",
            [meetingId, userId],
          );
        }

        await client.query("COMMIT");
        if (participant.rows[0].is_host && participant.rows[0].meeting_status === "active") {
          await notifyMeetingEnded(meetingId, userId);
        }
        return NextResponse.json({ success: true });
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    }

    if (action === "end") {
      const client = await db.connect();
      try {
        await client.query("BEGIN");
        const ended = await client.query(
          `UPDATE blink_meetings
           SET status = 'ended', ended_at = NOW()
           WHERE id = $1 AND host_id = $2 AND status = 'active'
           RETURNING id`,
          [meetingId, userId],
        );

        if (!ended.rows[0]) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "Only the host can end an active meeting." }, { status: 403 });
        }

        await client.query(
          `UPDATE blink_meet_participants
           SET left_at = COALESCE(left_at, NOW())
           WHERE meeting_id = $1`,
          [meetingId],
        );
        await client.query("DELETE FROM blink_meet_signals WHERE meeting_id = $1", [meetingId]);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }

      await notifyMeetingEnded(meetingId, userId);
      return NextResponse.json({ success: true });
    }

    if (action === "sendMessage") {
      if (!(await isActiveParticipant(meetingId, userId))) {
        return NextResponse.json({ error: "You are not an active participant in this meeting." }, { status: 403 });
      }
      const messageText = clean(body.message, 2000);
      if (!messageText) {
        return NextResponse.json({ error: "Enter a message before sending." }, { status: 400 });
      }
      const inserted = await db.query(
        `INSERT INTO blink_meet_messages (meeting_id, user_id, message_text)
         VALUES ($1, $2, $3)
         RETURNING id, user_id, message_text, created_at`,
        [meetingId, userId, messageText],
      );
      const sender = await db.query(
        `SELECT display_name FROM blink_meet_participants
         WHERE meeting_id = $1 AND user_id = $2`,
        [meetingId, userId],
      );
      return NextResponse.json({
        message: { ...inserted.rows[0], display_name: sender.rows[0]?.display_name || "BLIN9 Member" },
      }, { status: 201 });
    }

    if (action === "signal") {
      if (!(await isActiveParticipant(meetingId, userId))) {
        return NextResponse.json({ error: "You are not an active participant in this meeting." }, { status: 403 });
      }

      const recipientId = Number(body.toUserId);
      const signalType = clean(body.signalType, 20);
      const payload = body.payload;

      if (
        !Number.isSafeInteger(recipientId) ||
        recipientId <= 0 ||
        recipientId === userId ||
        !["offer", "answer", "ice"].includes(signalType) ||
        !payload ||
        typeof payload !== "object" ||
        Array.isArray(payload) ||
        JSON.stringify(payload).length > 16000
      ) {
        return NextResponse.json({ error: "Invalid signal or recipient." }, { status: 400 });
      }

      if (!(await isActiveParticipant(meetingId, recipientId))) {
        return NextResponse.json({ error: "Recipient is not an active meeting participant." }, { status: 404 });
      }

      const inserted = await db.query(
        `INSERT INTO blink_meet_signals
           (meeting_id, from_user_id, to_user_id, signal_type, payload)
         VALUES ($1, $2, $3, $4, $5::jsonb)
         RETURNING id`,
        [meetingId, userId, recipientId, signalType, JSON.stringify(payload)],
      );

      return NextResponse.json({ id: inserted.rows[0].id }, { status: 201 });
    }

    return NextResponse.json({ error: "Unknown Meet action." }, { status: 400 });
  } catch (error) {
    console.error("POST /api/meet:", error);
    return NextResponse.json({ error: "Meet database operation failed. Confirm that the Meet migration has been applied." }, { status: 500 });
  }
}
