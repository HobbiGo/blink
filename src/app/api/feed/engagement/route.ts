import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";


async function notifyPostAuthor(postId: string, actorId: number, eventType: string, title: string, body: string, activityId: string) {
  try {
    const post = await db.query(
      "SELECT author_id FROM feed_posts WHERE id = $1",
      [postId],
    );
    const recipientId = Number(post.rows[0]?.author_id);
    if (!recipientId || recipientId === actorId) return;
    await createNotification({
      recipientId,
      actorId,
      eventType,
      title,
      body,
      actionUrl: "/feed?postId=" + postId,
      entityType: "feed_post",
      entityId: postId,
      idempotencyKey: "feed-activity:" + activityId + ":" + recipientId,
    });
  } catch (error) {
    console.error("Feed activity notification:", error);
  }
}

async function currentUserId() {
  const session = await auth();
  const id = Number(session?.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function clean(value: unknown, maxLength = 2000) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function getPublisherContext(userId: number) {
  const result = await db.query(
    `SELECT active_account_type, active_company_id
     FROM user_account_settings WHERE user_id = $1 LIMIT 1`,
    [userId],
  );
  const settings = result.rows[0];
  if (!settings || !["personal", "company"].includes(settings.active_account_type)) {
    throw new Error("Select an active Personal or Company Account first.");
  }
  if (settings.active_account_type === "company") {
    if (!settings.active_company_id) throw new Error("Select an active company first.");
    const member = await db.query(
      `SELECT cm.id FROM company_members cm
       JOIN companies c ON c.id = cm.company_id
       WHERE cm.company_id = $1 AND cm.user_id = $2
         AND cm.membership_status = 'active' AND c.status = 'active'
       LIMIT 1`,
      [settings.active_company_id, userId],
    );
    if (!member.rows[0]) throw new Error("You are not an active member of the selected company.");
    return { publisherType: "company" as const, companyId: settings.active_company_id as string };
  }
  return { publisherType: "personal" as const, companyId: null };
}

async function canViewPost(postId: string, userId: number) {
  const result = await db.query(
    `SELECT p.id
     FROM feed_posts p
     WHERE p.id = $1
       AND p.status = 'published'
       AND p.moderation_status = 'approved'
       AND (
         (p.visibility = 'public' AND EXISTS (
           SELECT 1 FROM feed_post_destinations public_destination
           WHERE public_destination.post_id = p.id
             AND public_destination.destination_type = 'public'
         ))
         OR (p.visibility = 'private' AND p.author_id = $2)
         OR (p.visibility = 'public' AND EXISTS (
           SELECT 1
           FROM feed_post_destinations company_destination
           JOIN company_members cm ON cm.company_id = company_destination.company_id
           JOIN companies c ON c.id = cm.company_id
           WHERE company_destination.post_id = p.id
             AND company_destination.destination_type = 'company'
             AND cm.user_id = $2
             AND cm.membership_status = 'active'
             AND c.status = 'active'
         ))
       )
     LIMIT 1`,
    [postId, userId],
  );
  return Boolean(result.rows[0]);
}

export async function GET(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const postId = clean(request.nextUrl.searchParams.get("postId"), 36);
  if (!isUuid(postId)) return NextResponse.json({ error: "A valid post ID is required." }, { status: 400 });

  try {
    if (!(await canViewPost(postId, userId))) {
      return NextResponse.json({ error: "Post not found or access denied." }, { status: 404 });
    }

    const [comments, counts, likes, shares] = await Promise.all([
      db.query(
        `SELECT c.id, c.parent_id, c.content, c.created_at, c.author_id,
                COALESCE(NULLIF(pp.full_name, ''), u.name, 'BLIN9 Member') AS author_name,
                c.publisher_type,
                c.company_id,
                co.company_name,
                CASE
                  WHEN c.publisher_type = 'company' THEN COALESCE(co.company_name, 'Company Account')
                  WHEN c.publisher_type = 'personal' THEN COALESCE(NULLIF(pp.full_name, ''), u.name, 'Personal Account')
                  ELSE 'Legacy activity'
                END AS account_name
         FROM feed_comments c
         LEFT JOIN users u ON u.id = c.author_id
         LEFT JOIN personal_profiles pp ON pp.user_id = c.author_id
         LEFT JOIN companies co ON co.id = c.company_id
         WHERE c.post_id = $1 AND c.status = 'active'
         ORDER BY c.created_at ASC
         LIMIT 100`,
        [postId],
      ),
      db.query(
        `SELECT
           (SELECT COUNT(*)::int FROM feed_likes WHERE post_id = $1) AS like_count,
           (SELECT COUNT(*)::int FROM feed_comments WHERE post_id = $1 AND status = 'active') AS comment_count,
           (SELECT COUNT(*)::int FROM feed_shares WHERE post_id = $1) AS share_count,
           EXISTS (SELECT 1 FROM feed_likes WHERE post_id = $1 AND user_id = $2) AS viewer_liked`,
        [postId, userId],
      ),
      db.query(
        `SELECT l.user_id, l.publisher_type, l.company_id, l.created_at,
                CASE WHEN l.publisher_type = 'company' THEN COALESCE(co.company_name, 'Company Account')
                     WHEN l.publisher_type = 'personal' THEN COALESCE(NULLIF(pp.full_name, ''), u.name, 'Personal Account')
                     ELSE 'Legacy activity' END AS account_name
         FROM feed_likes l
         LEFT JOIN users u ON u.id = l.user_id
         LEFT JOIN personal_profiles pp ON pp.user_id = l.user_id
         LEFT JOIN companies co ON co.id = l.company_id
         WHERE l.post_id = $1 ORDER BY l.created_at DESC LIMIT 100`,
        [postId],
      ),
      db.query(
        `SELECT s.user_id, s.publisher_type, s.company_id, s.created_at,
                CASE WHEN s.publisher_type = 'company' THEN COALESCE(co.company_name, 'Company Account')
                     WHEN s.publisher_type = 'personal' THEN COALESCE(NULLIF(pp.full_name, ''), u.name, 'Personal Account')
                     ELSE 'Legacy activity' END AS account_name
         FROM feed_shares s
         LEFT JOIN users u ON u.id = s.user_id
         LEFT JOIN personal_profiles pp ON pp.user_id = s.user_id
         LEFT JOIN companies co ON co.id = s.company_id
         WHERE s.post_id = $1 ORDER BY s.created_at DESC LIMIT 100`,
        [postId],
      ),
    ]);

    return NextResponse.json({
      comments: comments.rows,
      likes: likes.rows,
      shares: shares.rows,
      engagement: counts.rows[0],
    });
  } catch (error) {
    console.error("GET /api/feed/engagement:", error);
    return NextResponse.json({ error: "Unable to load post engagement." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const action = clean(body.action, 20);

  try {
    if (action === "follow" || action === "unfollow") {
      const targetType = clean(body.targetType, 12);
      if (targetType === "personal") {
        const targetUserId = Number(body.targetUserId);
        if (!Number.isSafeInteger(targetUserId) || targetUserId <= 0 || targetUserId === userId) {
          return NextResponse.json({ error: "Choose a valid personal profile." }, { status: 400 });
        }

        const target = await db.query(
          "SELECT user_id FROM personal_profiles WHERE user_id = $1 AND visibility = 'public'",
          [targetUserId],
        );
        if (!target.rows[0]) return NextResponse.json({ error: "Public profile not found." }, { status: 404 });

        if (action === "follow") {
          const followed = await db.query(
            "INSERT INTO feed_follows (follower_user_id, target_type, target_user_id) VALUES ($1, 'personal', $2) ON CONFLICT DO NOTHING RETURNING follower_user_id",
            [userId, targetUserId],
          );
          if (followed.rows[0]) {
            try {
              await createNotification({
                recipientId: targetUserId,
                actorId: userId,
                eventType: "social.new_follower",
                title: "You have a new follower",
                body: "Someone started following your BLIN9 profile.",
                actionUrl: "/connect?view=connections",
                entityType: "profile",
                entityId: String(userId),
                idempotencyKey: "social-follow:" + userId + ":" + targetUserId + ":" + String(Date.now()),
              });
            } catch (notificationError) {
              console.error("Follow notification:", notificationError);
            }
          }
        } else {
          await db.query(
            "DELETE FROM feed_follows WHERE follower_user_id = $1 AND target_type = 'personal' AND target_user_id = $2",
            [userId, targetUserId],
          );
        }
        return NextResponse.json({ success: true, following: action === "follow" });
      }

      if (targetType === "company") {
        const companyId = clean(body.companyId, 36);
        if (!isUuid(companyId)) return NextResponse.json({ error: "Choose a valid company." }, { status: 400 });

        const target = await db.query("SELECT id FROM companies WHERE id = $1 AND status = 'active'", [companyId]);
        if (!target.rows[0]) return NextResponse.json({ error: "Company not found." }, { status: 404 });

        if (action === "follow") {
          await db.query(
            "INSERT INTO feed_follows (follower_user_id, target_type, target_company_id) VALUES ($1, 'company', $2) ON CONFLICT DO NOTHING",
            [userId, companyId],
          );
        } else {
          await db.query(
            "DELETE FROM feed_follows WHERE follower_user_id = $1 AND target_type = 'company' AND target_company_id = $2",
            [userId, companyId],
          );
        }
        return NextResponse.json({ success: true, following: action === "follow" });
      }

      return NextResponse.json({ error: "Invalid follow target." }, { status: 400 });
    }

    const postId = clean(body.postId, 36);
    if (!isUuid(postId)) return NextResponse.json({ error: "A valid post ID is required." }, { status: 400 });
    if (!(await canViewPost(postId, userId))) {
      return NextResponse.json({ error: "Post not found or access denied." }, { status: 404 });
    }

    if (action === "like") {
      const publisher = await getPublisherContext(userId);
      const liked = await db.query(
        "INSERT INTO feed_likes (post_id, user_id, publisher_type, company_id) VALUES ($1, $2, $3, $4) ON CONFLICT (post_id, user_id) DO UPDATE SET publisher_type = EXCLUDED.publisher_type, company_id = EXCLUDED.company_id, created_at = NOW() RETURNING created_at",
        [postId, userId, publisher.publisherType, publisher.companyId],
      );
      const dayKey = new Date(liked.rows[0].created_at).toISOString().slice(0, 10);
      await notifyPostAuthor(postId, userId, "feed.post_liked", "Your post received a like", "Someone liked your Feed post.", postId + ":" + userId + ":" + dayKey);
      return NextResponse.json({ success: true, liked: true });
    }

    if (action === "unlike") {
      await db.query("DELETE FROM feed_likes WHERE post_id = $1 AND user_id = $2", [postId, userId]);
      return NextResponse.json({ success: true, liked: false });
    }

    if (action === "comment") {
      const publisher = await getPublisherContext(userId);
      const content = clean(body.content, 2000);
      const parentId = body.parentId ? clean(body.parentId, 36) : null;
      if (!content) return NextResponse.json({ error: "Comment cannot be empty." }, { status: 400 });
      if (parentId && !isUuid(parentId)) return NextResponse.json({ error: "Invalid reply reference." }, { status: 400 });

      if (parentId) {
        const parent = await db.query(
          "SELECT id FROM feed_comments WHERE id = $1 AND post_id = $2 AND status = 'active'",
          [parentId, postId],
        );
        if (!parent.rows[0]) return NextResponse.json({ error: "The comment you are replying to is unavailable." }, { status: 404 });
      }

      const result = await db.query(
        "INSERT INTO feed_comments (post_id, author_id, parent_id, content, publisher_type, company_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, parent_id, content, created_at, publisher_type, company_id",
        [postId, userId, parentId, content, publisher.publisherType, publisher.companyId],
      );
      await notifyPostAuthor(postId, userId, "feed.post_commented", "New comment on your post", "Someone commented on your Feed post.", result.rows[0].id);
      return NextResponse.json({ comment: { ...result.rows[0], author_id: userId }, success: true }, { status: 201 });
    }

    if (action === "shareToInbox") {
      const recipientType = clean(body.recipientType, 12);
      const publisher = await getPublisherContext(userId);
      const postResult = await db.query(
        "SELECT id, title, content FROM feed_posts WHERE id = $1 AND status = 'published' AND moderation_status = 'approved'",
        [postId],
      );
      const post = postResult.rows[0];
      if (!post) return NextResponse.json({ error: "Post is unavailable." }, { status: 404 });

      const client = await db.connect();
      let conversationId = "";
      let messageId = "";
      let recipientIds: number[] = [];
      try {
        await client.query("BEGIN");

        if (recipientType === "personal") {
          const username = clean(body.username, 30).toLowerCase();
          if (!/^[a-z0-9_]{3,30}$/.test(username)) {
            await client.query("ROLLBACK");
            return NextResponse.json({ error: "Enter a valid BLIN9 username." }, { status: 400 });
          }
          const target = await client.query(
            "SELECT user_id FROM personal_profiles WHERE LOWER(username) = $1 LIMIT 1",
            [username],
          );
          const targetId = Number(target.rows[0]?.user_id);
          if (!targetId || targetId === userId) {
            await client.query("ROLLBACK");
            return NextResponse.json({ error: "Personal connection not found." }, { status: 404 });
          }
          const connection = await client.query(
            `SELECT 1 FROM user_connections
             WHERE status = 'accepted'
               AND ((requester_id = $1 AND recipient_id = $2) OR (requester_id = $2 AND recipient_id = $1))
             LIMIT 1`,
            [userId, targetId],
          );
          if (!connection.rows[0]) {
            await client.query("ROLLBACK");
            return NextResponse.json({ error: "You can send Feed posts only to an accepted Connect connection." }, { status: 403 });
          }
          const blocked = await client.query(
            `SELECT 1 FROM blink_conversation_blocks
             WHERE (blocker_user_id = $1 AND blocked_user_id = $2)
                OR (blocker_user_id = $2 AND blocked_user_id = $1)
             LIMIT 1`,
            [userId, targetId],
          );
          if (blocked.rows[0]) {
            await client.query("ROLLBACK");
            return NextResponse.json({ error: "Messaging is unavailable because one account has blocked the other." }, { status: 403 });
          }

          const directKey = [userId, targetId].sort((a, b) => a - b).join(":");
          const created = await client.query(
            `INSERT INTO blink_conversations(conversation_type, direct_key, created_by)
             VALUES ('direct', $1, $2)
             ON CONFLICT(direct_key) WHERE conversation_type = 'direct' DO NOTHING
             RETURNING id`,
            [directKey, userId],
          );
          const existing = created.rows[0] ? null : await client.query(
            "SELECT id FROM blink_conversations WHERE direct_key = $1 AND conversation_type = 'direct' LIMIT 1",
            [directKey],
          );
          conversationId = created.rows[0]?.id || existing?.rows[0]?.id;
          if (!conversationId) throw new Error("Unable to open the personal inbox.");
          await client.query(
            "INSERT INTO blink_conversation_members(conversation_id,user_id,role) VALUES($1,$2,'owner'),($1,$3,'member') ON CONFLICT DO NOTHING",
            [conversationId, userId, targetId],
          );
          recipientIds = [targetId];
        } else if (recipientType === "company") {
          const companyKey = clean(body.company, 80);
          if (!companyKey) {
            await client.query("ROLLBACK");
            return NextResponse.json({ error: "Enter a company slug or company ID." }, { status: 400 });
          }
          const company = await client.query(
            `SELECT id, company_name FROM companies
             WHERE status = 'active' AND (LOWER(slug) = LOWER($1) OR id::text = $1)
             LIMIT 1`,
            [companyKey],
          );
          if (!company.rows[0]) {
            await client.query("ROLLBACK");
            return NextResponse.json({ error: "Active company not found." }, { status: 404 });
          }
          const admins = await client.query(
            `SELECT cm.user_id
             FROM company_members cm
             WHERE cm.company_id = $1 AND cm.membership_status = 'active'
               AND cm.role IN ('owner', 'admin')
             ORDER BY CASE cm.role WHEN 'owner' THEN 0 ELSE 1 END, cm.created_at ASC`,
            [company.rows[0].id],
          );
          recipientIds = admins.rows.map((row: { user_id: number }) => Number(row.user_id))
            .filter((id: number) => id !== userId);
          const available: number[] = [];
          for (const recipientId of recipientIds) {
            const blocked = await client.query(
              `SELECT 1 FROM blink_conversation_blocks
               WHERE (blocker_user_id = $1 AND blocked_user_id = $2)
                  OR (blocker_user_id = $2 AND blocked_user_id = $1)
               LIMIT 1`,
              [userId, recipientId],
            );
            if (!blocked.rows[0]) available.push(recipientId);
          }
          recipientIds = available;
          if (recipientIds.length === 0) {
            await client.query("ROLLBACK");
            return NextResponse.json({ error: "This company has no available owner/admin inbox recipient." }, { status: 404 });
          }

          const created = await client.query(
            "INSERT INTO blink_conversations(conversation_type,title,created_by) VALUES('group',$1,$2) RETURNING id",
            ["BLIN9 · " + company.rows[0].company_name + " inbox", userId],
          );
          conversationId = created.rows[0].id;
          await client.query(
            "INSERT INTO blink_conversation_members(conversation_id,user_id,role) VALUES($1,$2,'owner') ON CONFLICT DO NOTHING",
            [conversationId, userId],
          );
          for (const recipientId of recipientIds) {
            await client.query(
              "INSERT INTO blink_conversation_members(conversation_id,user_id,role) VALUES($1,$2,'member') ON CONFLICT DO NOTHING",
              [conversationId, recipientId],
            );
          }
        } else {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "Choose Personal connection or Company inbox." }, { status: 400 });
        }

        const excerpt = clean(post.content, 700);
        const sharedText = "Shared a BLIN9 Feed post" +
          (post.title ? ": " + clean(post.title, 160) : "") +
          (excerpt ? "\n" + excerpt : "") +
          "\nOpen post: /feed?postId=" + postId;
        const sent = await client.query(
          "INSERT INTO blink_messages(conversation_id,sender_id,content) VALUES($1,$2,$3) RETURNING id",
          [conversationId, userId, sharedText],
        );
        messageId = sent.rows[0].id;
        await client.query(
          "UPDATE blink_conversations SET last_message_at = NOW(), updated_at = NOW() WHERE id = $1",
          [conversationId],
        );
        await client.query(
          "INSERT INTO feed_shares(post_id,user_id,share_type,publisher_type,company_id) VALUES($1,$2,'chat',$3,$4)",
          [postId, userId, publisher.publisherType, publisher.companyId],
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }

      for (const recipientId of recipientIds) {
        try {
          await createNotification({
            recipientId,
            actorId: userId,
            eventType: "feed.post_shared_in_chat",
            title: "A Feed post was shared with you",
            body: "Open your BLIN9 inbox to view the shared post.",
            actionUrl: "/chat?conversationId=" + conversationId,
            entityType: "chat_message",
            entityId: messageId,
            idempotencyKey: "feed-share-chat:" + messageId + ":" + recipientId,
          });
        } catch (notificationError) {
          console.error("Feed inbox share notification:", notificationError);
        }
      }

      return NextResponse.json({ success: true, conversationId, messageId }, { status: 201 });
    }

    if (action === "share") {
      const publisher = await getPublisherContext(userId);
      await db.query(
        "INSERT INTO feed_shares (post_id, user_id, share_type, publisher_type, company_id) VALUES ($1, $2, 'external', $3, $4)",
        [postId, userId, publisher.publisherType, publisher.companyId],
      );
      return NextResponse.json({ success: true });
    }

    if (action === "report") {
      const publisher = await getPublisherContext(userId);
      const reason = clean(body.reason, 40);
      const details = clean(body.details, 1000);
      const allowedReasons = ["spam", "harassment", "illegal", "misinformation", "other"];
      if (!allowedReasons.includes(reason)) {
        return NextResponse.json({ error: "Choose a valid report reason." }, { status: 400 });
      }

      const existing = await db.query(
        "SELECT id FROM feed_reports WHERE post_id = $1 AND reporter_user_id = $2 AND status IN ('open', 'reviewing') LIMIT 1",
        [postId, userId],
      );
      if (existing.rows[0]) return NextResponse.json({ success: true, alreadyReported: true });

      await db.query(
        "INSERT INTO feed_reports (post_id, reporter_user_id, reason, details, publisher_type, company_id) VALUES ($1, $2, $3, $4, $5, $6)",
        [postId, userId, reason, details || null, publisher.publisherType, publisher.companyId],
      );
      return NextResponse.json({ success: true }, { status: 201 });
    }

    return NextResponse.json({ error: "Unknown Feed action." }, { status: 400 });
  } catch (error) {
    console.error("POST /api/feed/engagement:", error);
    const message = error instanceof Error ? error.message : "";
    const safeContextError = /^(Select an active|You are not an active member)/.test(message);
    return NextResponse.json(
      { error: safeContextError ? message : "Unable to complete Feed action. Please try again." },
      { status: safeContextError ? 400 : 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const commentId = clean(body?.commentId, 36);
  const content = clean(body?.content, 2000);
  if (!isUuid(commentId) || !content) {
    return NextResponse.json({ error: "A valid comment and non-empty text are required." }, { status: 400 });
  }

  try {
    const result = await db.query(
      `UPDATE feed_comments c
       SET content = $3, updated_at = NOW()
       WHERE c.id = $1 AND c.author_id = $2 AND c.status = 'active'
         AND EXISTS (
           SELECT 1 FROM feed_posts p
           WHERE p.id = c.post_id AND p.status = 'published'
             AND p.moderation_status = 'approved'
             AND (
               (p.visibility = 'private' AND p.author_id = $2)
               OR (p.visibility = 'public' AND (
                 EXISTS (SELECT 1 FROM feed_post_destinations d WHERE d.post_id = p.id AND d.destination_type = 'public')
                 OR EXISTS (
                   SELECT 1 FROM feed_post_destinations d
                   JOIN company_members cm ON cm.company_id = d.company_id
                   JOIN companies co ON co.id = cm.company_id
                   WHERE d.post_id = p.id AND d.destination_type = 'company'
                     AND cm.user_id = $2 AND cm.membership_status = 'active' AND co.status = 'active'
                 )
               ))
             )
         )
       RETURNING c.id, c.content, c.updated_at`,
      [commentId, userId, content],
    );
    if (!result.rows[0]) return NextResponse.json({ error: "Comment not found or cannot be edited." }, { status: 404 });
    return NextResponse.json({ comment: result.rows[0] });
  } catch (error) {
    console.error("PATCH /api/feed/engagement:", error);
    return NextResponse.json({ error: "Unable to edit comment." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const commentId = clean(request.nextUrl.searchParams.get("commentId"), 36);
  if (!isUuid(commentId)) return NextResponse.json({ error: "A valid comment ID is required." }, { status: 400 });

  try {
    const result = await db.query(
      `UPDATE feed_comments c
       SET status = 'removed', updated_at = NOW()
       FROM feed_posts p
       WHERE c.id = $1 AND p.id = c.post_id
         AND (c.author_id = $2 OR p.author_id = $2)
         AND c.status = 'active'
         AND (
           (p.visibility = 'private' AND p.author_id = $2)
           OR (p.visibility = 'public' AND (
             EXISTS (SELECT 1 FROM feed_post_destinations d WHERE d.post_id = p.id AND d.destination_type = 'public')
             OR EXISTS (
               SELECT 1 FROM feed_post_destinations d
               JOIN company_members cm ON cm.company_id = d.company_id
               JOIN companies co ON co.id = cm.company_id
               WHERE d.post_id = p.id AND d.destination_type = 'company'
                 AND cm.user_id = $2 AND cm.membership_status = 'active' AND co.status = 'active'
             )
           ))
         )
       RETURNING c.id`,
      [commentId, userId],
    );
    if (!result.rows[0]) return NextResponse.json({ error: "Comment not found or cannot be removed." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/feed/engagement:", error);
    return NextResponse.json({ error: "Unable to remove comment." }, { status: 500 });
  }
}
