import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function uid() {
  const session = await auth();
  const id = Number(session?.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function clean(value: unknown, maxLength = 5000) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}


async function notifyCircleOwner(circleId: string, actorId: number, eventType: string, title: string, body: string) {
  try {
    const result = await db.query(
      `SELECT c.owner_id, c.name
       FROM blink_circles c
       WHERE c.id = $1 AND c.owner_id <> $2`,
      [circleId, actorId],
    );
    const ownerId = Number(result.rows[0]?.owner_id);
    if (!ownerId) return;
    await createNotification({
      recipientId: ownerId,
      actorId,
      eventType,
      title,
      body,
      actionUrl: "/circle?circleId=" + circleId,
      entityType: "circle",
      entityId: circleId,
      idempotencyKey: "circle:" + circleId + ":" + eventType + ":" + actorId,
    });
  } catch (error) {
    console.error("Circle owner notification:", error);
  }
}

async function notifyCircleMembers(circleId: string, actorId: number, postId: string, circleName: string) {
  try {
    const members = await db.query(
      `SELECT user_id
       FROM blink_circle_members
       WHERE circle_id = $1 AND status = 'active' AND user_id <> $2
       LIMIT 500`,
      [circleId, actorId],
    );
    await Promise.all(members.rows.map(async (member: { user_id: number }) => {
      try {
        await createNotification({
          recipientId: Number(member.user_id),
          actorId,
          eventType: "circle.new_post",
          title: "New post in " + circleName.slice(0, 100),
          body: "A Circle member shared a new discussion.",
          actionUrl: "/circle?circleId=" + circleId,
          entityType: "circle_post",
          entityId: postId,
          idempotencyKey: "circle-post:" + postId + ":" + member.user_id,
        });
      } catch (error) {
        console.error("Circle post notification:", error);
      }
    }));
  } catch (error) {
    console.error("Circle member notification lookup:", error);
  }
}

export async function GET(request: NextRequest) {
  const userId = await uid();
  if (!userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const circleId = clean(request.nextUrl.searchParams.get("circleId"), 64);

  try {
    if (circleId) {
      const result = await db.query(
        `SELECT c.*, m.role, m.status AS membership_status
         FROM blink_circles c
         LEFT JOIN blink_circle_members m
           ON m.circle_id = c.id AND m.user_id = $2
         WHERE c.id = $1
           AND (c.visibility = 'public' OR m.status IN ('active', 'pending'))`,
        [circleId, userId],
      );

      const circle = result.rows[0];
      if (!circle) {
        return NextResponse.json({ error: "Circle not found or access denied." }, { status: 404 });
      }

      const canReadPosts = circle.visibility === "public" || circle.membership_status === "active";
      const posts = canReadPosts
        ? await db.query(
            `SELECT p.id, p.content, p.created_at, u.name AS author_name
             FROM blink_circle_posts p
             JOIN users u ON u.id = p.author_id
             WHERE p.circle_id = $1
             ORDER BY p.created_at DESC
             LIMIT 50`,
            [circleId],
          )
        : { rows: [] };

      const members = circle.role === "owner"
        ? await db.query(
            `SELECT m.user_id, m.role, m.status, m.joined_at, u.name AS display_name
             FROM blink_circle_members m
             JOIN users u ON u.id = m.user_id
             WHERE m.circle_id = $1
             ORDER BY CASE m.status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,
                      m.created_at ASC`,
            [circleId],
          )
        : { rows: [] };

      return NextResponse.json({
        circle,
        posts: posts.rows,
        canReadPosts,
        members: members.rows,
      });
    }

    const query = clean(request.nextUrl.searchParams.get("q"), 80);
    const result = await db.query(
      `SELECT
         c.id, c.name, c.slug, c.description, c.visibility, c.created_at,
         COALESCE(m.status, 'none') AS membership_status,
         (SELECT COUNT(*)::int
          FROM blink_circle_members x
          WHERE x.circle_id = c.id AND x.status = 'active') AS member_count
       FROM blink_circles c
       LEFT JOIN blink_circle_members m
         ON m.circle_id = c.id AND m.user_id = $1
       WHERE (c.visibility = 'public' OR m.status IN ('active', 'pending'))
         AND ($2 = '' OR c.name ILIKE '%' || $2 || '%' OR c.description ILIKE '%' || $2 || '%')
       ORDER BY c.created_at DESC
       LIMIT 60`,
      [userId, query],
    );

    return NextResponse.json({ circles: result.rows });
  } catch (error) {
    console.error("GET /api/circle:", error);
    return NextResponse.json({ error: "Unable to load Circle." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const userId = await uid();
  if (!userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const action = clean(body.action, 30);

  try {
    if (action === "create") {
      const name = clean(body.name, 120);
      const description = clean(body.description, 2000);
      const visibility = body.visibility === "private" ? "private" : "public";

      if (name.length < 3) {
        return NextResponse.json({ error: "Circle name must contain at least 3 characters." }, { status: 400 });
      }

      const slug =
        name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120) +
        "-" + randomUUID().slice(0, 8);

      const client = await db.connect();
      try {
        await client.query("BEGIN");
        const created = await client.query(
          `INSERT INTO blink_circles (name, slug, description, visibility, owner_id)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING *`,
          [name, slug, description, visibility, userId],
        );
        await client.query(
          `INSERT INTO blink_circle_members (circle_id, user_id, role, status, joined_at)
           VALUES ($1, $2, 'owner', 'active', NOW())`,
          [created.rows[0].id, userId],
        );
        await client.query("COMMIT");
        return NextResponse.json({ circle: created.rows[0] }, { status: 201 });
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    }

    if (action === "leave") {
      const circleId = clean(body.circleId, 64);
      const result = await db.query(
        `DELETE FROM blink_circle_members m
         USING blink_circles c
         WHERE m.circle_id = c.id
           AND m.circle_id = $1
           AND m.user_id = $2
           AND c.owner_id <> $2
         RETURNING m.user_id`,
        [circleId, userId],
      );
      if (!result.rows[0]) {
        return NextResponse.json({ error: "Membership not found. Circle owners cannot leave their own Circle." }, { status: 404 });
      }
      return NextResponse.json({ success: true, status: "none" });
    }

    if (action === "join") {
      const circleId = clean(body.circleId, 64);
      const found = await db.query(
        "SELECT id, visibility FROM blink_circles WHERE id = $1",
        [circleId],
      );
      if (!found.rows[0]) {
        return NextResponse.json({ error: "Circle not found." }, { status: 404 });
      }

      const requestedStatus = found.rows[0].visibility === "public" ? "active" : "pending";
      const existing = await db.query(
        "SELECT status FROM blink_circle_members WHERE circle_id = $1 AND user_id = $2",
        [circleId, userId],
      );
      if (existing.rows[0]?.status === "banned") {
        return NextResponse.json({ error: "You cannot rejoin this Circle." }, { status: 403 });
      }

      const membership = await db.query(
        `INSERT INTO blink_circle_members (circle_id, user_id, status, joined_at)
         VALUES ($1, $2, $3, CASE WHEN $3 = 'active' THEN NOW() ELSE NULL END)
         ON CONFLICT (circle_id, user_id)
         DO UPDATE SET
           status = CASE
             WHEN blink_circle_members.status = 'banned' THEN 'banned'
             ELSE EXCLUDED.status
           END,
           joined_at = CASE
             WHEN blink_circle_members.status = 'banned' THEN blink_circle_members.joined_at
             WHEN EXCLUDED.status = 'active' THEN COALESCE(blink_circle_members.joined_at, NOW())
             ELSE blink_circle_members.joined_at
           END
         RETURNING status`,
        [circleId, userId, requestedStatus],
      );

      const status = membership.rows[0]?.status;
      if (status === "banned") {
        return NextResponse.json({ error: "You cannot rejoin this Circle." }, { status: 403 });
      }
      if (status === "pending") {
        await notifyCircleOwner(circleId, userId, "circle.join_requested", "Circle membership requested", "A member requested access to your private Circle.");
      }
      return NextResponse.json({ success: true, status });
    }

    if (action === "post") {
      const circleId = clean(body.circleId, 64);
      const content = clean(body.content, 5000);
      if (!content) {
        return NextResponse.json({ error: "Post content is required." }, { status: 400 });
      }

      const membership = await db.query(
        `SELECT c.visibility, m.status
         FROM blink_circles c
         LEFT JOIN blink_circle_members m
           ON m.circle_id = c.id AND m.user_id = $2
         WHERE c.id = $1`,
        [circleId, userId],
      );
      const row = membership.rows[0];
      if (!row || (row.visibility === "private" && row.status !== "active") ||
          (row.visibility === "public" && row.status !== "active")) {
        return NextResponse.json({ error: "Join this Circle before posting." }, { status: 403 });
      }

      const created = await db.query(
        `INSERT INTO blink_circle_posts (circle_id, author_id, content)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [circleId, userId, content],
      );
      const circle = await db.query("SELECT name FROM blink_circles WHERE id = $1", [circleId]);
      await notifyCircleMembers(circleId, userId, created.rows[0].id, circle.rows[0]?.name || "your Circle");
      return NextResponse.json({ post: created.rows[0] }, { status: 201 });
    }

    return NextResponse.json({ error: "Unknown Circle action." }, { status: 400 });
  } catch (error) {
    console.error("POST /api/circle:", error);
    return NextResponse.json({ error: "Circle action failed." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const userId = await uid();
  if (!userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const circleId = clean(body?.circleId, 64);
  const targetUserId = Number(body?.userId);
  const action = clean(body?.action, 20);

  if (!circleId || !Number.isSafeInteger(targetUserId) || targetUserId <= 0 ||
      !["approve", "ban", "remove"].includes(action)) {
    return NextResponse.json({ error: "Invalid membership action." }, { status: 400 });
  }

  if (targetUserId === userId) {
    return NextResponse.json({ error: "The Circle owner cannot change their own membership here." }, { status: 400 });
  }

  try {
    if (action === "remove") {
      const removed = await db.query(
        `DELETE FROM blink_circle_members m
         USING blink_circles c
         WHERE m.circle_id = c.id
           AND m.circle_id = $1
           AND m.user_id = $2
           AND c.owner_id = $3
         RETURNING m.user_id`,
        [circleId, targetUserId, userId],
      );
      if (!removed.rows[0]) {
        return NextResponse.json({ error: "Member not found or you are not the Circle owner." }, { status: 404 });
      }
      return NextResponse.json({ success: true, removed: true });
    }

    if (action === "approve") {
      const approved = await db.query(
        `UPDATE blink_circle_members m
         SET status = 'active', joined_at = COALESCE(m.joined_at, NOW())
         FROM blink_circles c
         WHERE m.circle_id = c.id
           AND m.circle_id = $1
           AND m.user_id = $2
           AND c.owner_id = $3
           AND m.status = 'pending'
         RETURNING m.user_id, m.status`,
        [circleId, targetUserId, userId],
      );
      if (!approved.rows[0]) {
        return NextResponse.json({ error: "Pending request not found or you are not the Circle owner." }, { status: 404 });
      }
      try {
        await createNotification({
          recipientId: targetUserId,
          actorId: userId,
          eventType: "circle.join_approved",
          title: "Circle request approved",
          body: "Your request to join a Circle has been approved.",
          actionUrl: "/circle?circleId=" + circleId,
          entityType: "circle",
          entityId: circleId,
          idempotencyKey: "circle-approved:" + circleId + ":" + targetUserId,
        });
      } catch (error) {
        console.error("Circle approval notification:", error);
      }
      return NextResponse.json({ membership: approved.rows[0] });
    }

    const banned = await db.query(
      `UPDATE blink_circle_members m
       SET status = 'banned'
       FROM blink_circles c
       WHERE m.circle_id = c.id
         AND m.circle_id = $1
         AND m.user_id = $2
         AND c.owner_id = $3
         AND m.status IN ('pending', 'active')
       RETURNING m.user_id, m.status`,
      [circleId, targetUserId, userId],
    );
    if (!banned.rows[0]) {
      return NextResponse.json({ error: "Member not found or you are not the Circle owner." }, { status: 404 });
    }
    return NextResponse.json({ membership: banned.rows[0] });
  } catch (error) {
    console.error("PATCH /api/circle:", error);
    return NextResponse.json({ error: "Unable to update Circle membership." }, { status: 500 });
  }
}
