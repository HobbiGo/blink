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

function clean(value: unknown, max = 2000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function validUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function isMember(conversationId: string, userId: number) {
  const result = await db.query(
    `SELECT cm.role,cm.last_read_at
     FROM blink_conversation_members cm
     JOIN blink_conversations c ON c.id=cm.conversation_id
     WHERE cm.conversation_id=$1 AND cm.user_id=$2
       AND (
         c.conversation_type<>'direct'
         OR EXISTS (
           SELECT 1
           FROM blink_conversation_members other_member
           JOIN user_connections accepted_connection
             ON accepted_connection.status='accepted'
            AND accepted_connection.user_low_id=LEAST(other_member.user_id,$2)
            AND accepted_connection.user_high_id=GREATEST(other_member.user_id,$2)
           WHERE other_member.conversation_id=c.id
             AND other_member.user_id<>$2
         )
       )
       AND (
         c.conversation_type<>'company'
         OR EXISTS (
           SELECT 1 FROM company_members active_member
           JOIN companies co ON co.id=active_member.company_id
           WHERE active_member.company_id=c.company_id
             AND active_member.user_id=$2
             AND active_member.membership_status='active'
             AND co.status='active'
         )
       )
       AND (
         c.conversation_type<>'business'
         OR EXISTS (
           SELECT 1 FROM blink_business_conversation_companies bc
           JOIN company_members bcm ON bcm.company_id=bc.company_id
           JOIN companies bco ON bco.id=bc.company_id
           WHERE bc.conversation_id=c.id AND bcm.user_id=$2
             AND bcm.membership_status='active' AND bco.status='active'
         )
       )
       AND (
         c.circle_id IS NULL
         OR EXISTS (
           SELECT 1 FROM blink_circle_members circle_member
           WHERE circle_member.circle_id=c.circle_id
             AND circle_member.user_id=$2
             AND circle_member.status='active'
         )
       )
       AND (
         c.hub_id IS NULL
         OR EXISTS (
           SELECT 1 FROM blink_hub_members hub_member
           WHERE hub_member.hub_id=c.hub_id
             AND hub_member.user_id=$2
         )
       )`,
    [conversationId, userId],
  );
  return result.rows[0] || null;
}

async function isBlocked(userA: number, userB: number) {
  const result = await db.query(
    `SELECT 1 FROM blink_conversation_blocks
     WHERE (blocker_user_id=$1 AND blocked_user_id=$2)
        OR (blocker_user_id=$2 AND blocked_user_id=$1)
     LIMIT 1`,
    [userA, userB],
  );
  return Boolean(result.rows[0]);
}

async function notifyMembers(conversationId: string, senderId: number, messageId: string, content: string) {
  try {
    const recipients = await db.query(
      `SELECT m.user_id,c.title,co.company_name
       FROM blink_conversation_members m
       JOIN blink_conversations c ON c.id=m.conversation_id
       LEFT JOIN companies co ON co.id=c.company_id
       WHERE m.conversation_id=$1 AND m.user_id<>$2 AND m.muted_at IS NULL
         AND (
           c.conversation_type<>'company'
           OR EXISTS (
             SELECT 1 FROM company_members active_member
             WHERE active_member.company_id=c.company_id
               AND active_member.user_id=m.user_id
               AND active_member.membership_status='active'
           )
         )
         AND (
           c.conversation_type<>'business'
           OR EXISTS (
             SELECT 1 FROM blink_business_conversation_companies bc
             JOIN company_members bcm ON bcm.company_id=bc.company_id
             WHERE bc.conversation_id=c.id AND bcm.user_id=m.user_id
               AND bcm.membership_status='active'
           )
         )
         AND (
           c.circle_id IS NULL
           OR EXISTS (
             SELECT 1 FROM blink_circle_members circle_member
             WHERE circle_member.circle_id=c.circle_id
               AND circle_member.user_id=m.user_id
               AND circle_member.status='active'
           )
         )
         AND (
           c.hub_id IS NULL
           OR EXISTS (
             SELECT 1 FROM blink_hub_members hub_member
             WHERE hub_member.hub_id=c.hub_id
               AND hub_member.user_id=m.user_id
           )
         )`,
      [conversationId, senderId],
    );
    await Promise.all(recipients.rows.map(async (recipient: any) => {
      try {
        await createNotification({
          recipientId: recipient.user_id,
          actorId: senderId,
          eventType: "chat.message_received",
          title: "New BLIN9 Chat message",
          body: content.slice(0, 120),
          actionUrl: "/chat?conversationId=" + conversationId,
          entityType: "chat_message",
          entityId: messageId,
          idempotencyKey: "chat-message:" + messageId + ":" + recipient.user_id,
        });
      } catch (error) {
        console.error("Chat notification:", error);
      }
    }));
  } catch (error) {
    console.error("Chat notification lookup:", error);
  }
}

export async function GET(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const conversationId = clean(request.nextUrl.searchParams.get("conversationId"), 36);

  try {
    if (conversationId) {
      if (!validUuid(conversationId)) {
        return NextResponse.json({ error: "Invalid conversation ID." }, { status: 400 });
      }
      const membership = await isMember(conversationId, userId);
      if (!membership) return NextResponse.json({ error: "Conversation not found or access denied." }, { status: 404 });

      const [conversation, messages, members] = await Promise.all([
        db.query(
          `SELECT c.id,c.conversation_type,c.purchase_order_id,c.circle_id,c.hub_id,
                  COALESCE(c.title,co.company_name,(
                    SELECT COALESCE(pp.full_name,u.name,'BLINK Member')
                    FROM blink_conversation_members other
                    JOIN users u ON u.id=other.user_id
                    LEFT JOIN personal_profiles pp ON pp.user_id=other.user_id
                    WHERE other.conversation_id=c.id AND other.user_id<>$2
                    LIMIT 1
                  ),'Group conversation') AS title,
                  c.company_id,c.created_at,c.last_message_at
           FROM blink_conversations c
           LEFT JOIN companies co ON co.id=c.company_id
           WHERE c.id=$1`,
          [conversationId, userId],
        ),
        db.query(
          `SELECT * FROM (
             SELECT m.id,m.sender_id,m.sender_company_id,m.content,m.created_at,m.edited_at,m.deleted_at,
                    COALESCE(sender_company.company_name,u.name,pp.full_name,'BLIN9 Member') AS sender_name,
                    pp.avatar_url AS sender_avatar_url,
                    COALESCE((
                      SELECT json_agg(json_build_object('reaction',r.reaction,'count',r.count,'viewer_reacted',r.viewer_reacted))
                      FROM (
                        SELECT mr.reaction,COUNT(*)::int AS count,
                               BOOL_OR(mr.user_id=$2) AS viewer_reacted
                        FROM blink_message_reactions mr
                        WHERE mr.message_id=m.id
                        GROUP BY mr.reaction
                      ) r
                    ),'[]'::json) AS reactions
             FROM blink_messages m
             JOIN users u ON u.id=m.sender_id
             LEFT JOIN personal_profiles pp ON pp.user_id=m.sender_id
             LEFT JOIN companies sender_company ON sender_company.id=m.sender_company_id
             WHERE m.conversation_id=$1
             ORDER BY m.created_at DESC,m.id DESC
             LIMIT 100
           ) recent
           ORDER BY created_at ASC,id ASC`,
          [conversationId, userId],
        ),
        db.query(
          `SELECT m.user_id,m.role,m.last_read_at,
                  COALESCE(pp.full_name,u.name,'BLINK Member') AS display_name,
                  pp.username,pp.avatar_url
           FROM blink_conversation_members m
           JOIN users u ON u.id=m.user_id
           LEFT JOIN personal_profiles pp ON pp.user_id=m.user_id
           WHERE m.conversation_id=$1
             AND (
               EXISTS (SELECT 1 FROM blink_conversations cx WHERE cx.id=m.conversation_id AND cx.conversation_type NOT IN ('company','business'))
               OR EXISTS (
                 SELECT 1 FROM blink_conversations cx
                 JOIN company_members active_member ON active_member.company_id=cx.company_id
                 WHERE cx.id=m.conversation_id AND cx.conversation_type='company'
                   AND active_member.user_id=m.user_id AND active_member.membership_status='active'
               )
               OR EXISTS (
                 SELECT 1 FROM blink_conversations cx
                 JOIN blink_business_conversation_companies bc ON bc.conversation_id=cx.id
                 JOIN company_members active_member ON active_member.company_id=bc.company_id
                 WHERE cx.id=m.conversation_id AND cx.conversation_type='business'
                   AND active_member.user_id=m.user_id AND active_member.membership_status='active'
               )
             )
           ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,m.joined_at ASC`,
          [conversationId],
        ),
      ]);

      await db.query(
        "UPDATE blink_conversation_members SET last_read_at=NOW() WHERE conversation_id=$1 AND user_id=$2",
        [conversationId, userId],
      );

      return NextResponse.json({
        viewerId: userId,
        conversation: conversation.rows[0],
        messages: messages.rows.map((message: any) => ({
          ...message,
          content: message.deleted_at ? "This message was removed." : message.content,
          canEdit: Number(message.sender_id) === userId && !message.deleted_at,
        })),
        members: members.rows,
        role: membership.role,
      });
    }

    const conversations = await db.query(
      `SELECT
         c.id,c.conversation_type,c.purchase_order_id,c.circle_id,c.hub_id,
         COALESCE(c.title,co.company_name,(
           SELECT COALESCE(pp.full_name,u.name,'BLINK Member')
           FROM blink_conversation_members other
           JOIN users u ON u.id=other.user_id
           LEFT JOIN personal_profiles pp ON pp.user_id=other.user_id
           WHERE other.conversation_id=c.id AND other.user_id<>$1
           LIMIT 1
         ),'Group conversation') AS title,
         (SELECT pp.avatar_url FROM blink_conversation_members other LEFT JOIN personal_profiles pp ON pp.user_id=other.user_id WHERE other.conversation_id=c.id AND other.user_id<>$1 ORDER BY other.joined_at ASC LIMIT 1) AS preview_avatar_url,
         c.last_message_at,
         COALESCE(CASE WHEN last_message.deleted_at IS NOT NULL THEN 'This message was removed.' ELSE last_message.content END,'') AS last_message,
         COALESCE(unread.unread_count,0)::int AS unread_count,
         (SELECT COUNT(*)::int FROM blink_conversation_members all_members WHERE all_members.conversation_id=c.id) AS member_count,
         EXISTS (
           SELECT 1
           FROM blink_conversations dc
           JOIN blink_conversation_members other ON other.conversation_id=dc.id AND other.user_id<>$1
           JOIN blink_conversation_blocks b
             ON (b.blocker_user_id=$1 AND b.blocked_user_id=other.user_id)
             OR (b.blocker_user_id=other.user_id AND b.blocked_user_id=$1)
           WHERE dc.id=c.id AND dc.conversation_type='direct'
         ) AS blocked,
         EXISTS (
           SELECT 1 FROM blink_conversation_members other
           JOIN blink_conversation_blocks b ON b.blocker_user_id=$1 AND b.blocked_user_id=other.user_id
           WHERE other.conversation_id=c.id AND other.user_id<>$1 AND c.conversation_type='direct'
         ) AS viewer_blocked,
         EXISTS (
           SELECT 1 FROM blink_conversation_members other
           JOIN blink_conversation_blocks b ON b.blocker_user_id=other.user_id AND b.blocked_user_id=$1
           WHERE other.conversation_id=c.id AND other.user_id<>$1 AND c.conversation_type='direct'
         ) AS blocked_by_other
       FROM blink_conversation_members mine
       JOIN blink_conversations c ON c.id=mine.conversation_id
       LEFT JOIN companies co ON co.id=c.company_id
       LEFT JOIN LATERAL (
         SELECT content,deleted_at FROM blink_messages
         WHERE conversation_id=c.id
         ORDER BY created_at DESC,id DESC LIMIT 1
       ) last_message ON TRUE
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS unread_count
         FROM blink_messages msg
         WHERE msg.conversation_id=c.id
           AND msg.sender_id<>$1
           AND msg.deleted_at IS NULL
           AND (mine.last_read_at IS NULL OR msg.created_at>mine.last_read_at)
       ) unread ON TRUE
       WHERE mine.user_id=$1
         AND (
           c.conversation_type<>'direct'
           OR EXISTS (
             SELECT 1
             FROM blink_conversation_members direct_other
             JOIN user_connections accepted_connection
               ON accepted_connection.status='accepted'
              AND accepted_connection.user_low_id=LEAST(direct_other.user_id,$1)
              AND accepted_connection.user_high_id=GREATEST(direct_other.user_id,$1)
             WHERE direct_other.conversation_id=c.id
               AND direct_other.user_id<>$1
           )
         )
         AND (
           c.conversation_type<>'company'
           OR EXISTS (
             SELECT 1 FROM company_members active_member
             WHERE active_member.company_id=c.company_id
               AND active_member.user_id=$1
               AND active_member.membership_status='active'
           )
         )
         AND (
           c.conversation_type<>'business'
           OR EXISTS (
             SELECT 1 FROM blink_business_conversation_companies bc
             JOIN company_members bcm ON bcm.company_id=bc.company_id
             WHERE bc.conversation_id=c.id AND bcm.user_id=$1
               AND bcm.membership_status='active'
           )
         )
         AND (
           c.circle_id IS NULL
           OR EXISTS (
             SELECT 1 FROM blink_circle_members circle_member
             WHERE circle_member.circle_id=c.circle_id
               AND circle_member.user_id=$1
               AND circle_member.status='active'
           )
         )
         AND (
           c.hub_id IS NULL
           OR EXISTS (
             SELECT 1 FROM blink_hub_members hub_member
             WHERE hub_member.hub_id=c.hub_id
               AND hub_member.user_id=$1
           )
         )
       ORDER BY COALESCE(c.last_message_at,c.updated_at) DESC
       LIMIT 60`,
      [userId],
    );

    return NextResponse.json({ conversations: conversations.rows, viewerId: userId });
  } catch (error) {
    console.error("GET /api/chat:", error);
    return NextResponse.json({ error: "Unable to load Chat." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const action = clean(body.action, 24);

  try {
    if (action === "createDirect") {
      const username = clean(body.username, 30).toLowerCase();
      if (!/^[a-z0-9_]{3,30}$/.test(username)) {
        return NextResponse.json({ error: "Enter a valid BLINK username." }, { status: 400 });
      }

      const target = await db.query(
        `SELECT p.user_id,p.visibility
         FROM personal_profiles p
         WHERE LOWER(p.username)=$1 LIMIT 1`,
        [username],
      );
      const targetId = Number(target.rows[0]?.user_id);
      if (!targetId) return NextResponse.json({ error: "BLINK username not found." }, { status: 404 });
      if (targetId === userId) return NextResponse.json({ error: "You cannot start a conversation with yourself." }, { status: 400 });

      const acceptedConnection = await db.query(
        `SELECT 1 FROM user_connections
         WHERE status='accepted'
           AND ((requester_id=$1 AND recipient_id=$2) OR (recipient_id=$1 AND requester_id=$2))
         LIMIT 1`,
        [userId,targetId],
      );
      if (!acceptedConnection.rows[0]) {
        return NextResponse.json(
          { error: "Send a connection request and wait for acceptance before starting a personal chat." },
          { status: 403 },
        );
      }
      if (await isBlocked(userId,targetId)) return NextResponse.json({ error: "A conversation cannot be started because one account has blocked the other." }, { status: 403 });

      const directKey = [userId,targetId].sort((a,b) => a-b).join(":");
      const client = await db.connect();
      let id = "";
      try {
        await client.query("BEGIN");
        const created = await client.query(
          `INSERT INTO blink_conversations(conversation_type,direct_key,created_by)
           VALUES('direct',$1,$2)
           ON CONFLICT(direct_key) WHERE conversation_type='direct' DO NOTHING
           RETURNING id`,
          [directKey,userId],
        );
        id = created.rows[0]?.id;
        if (!id) {
          const existing = await client.query("SELECT id FROM blink_conversations WHERE direct_key=$1 AND conversation_type='direct'",[directKey]);
          id = existing.rows[0]?.id;
        }
        await client.query(
          "INSERT INTO blink_conversation_members(conversation_id,user_id,role) VALUES($1,$2,'owner'),($1,$3,'member') ON CONFLICT DO NOTHING",
          [id,userId,targetId],
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
      return NextResponse.json({ conversationId:id },{status:201});
    }

    if (action === "createOrderConversation") {
      const orderId = clean(body.orderId, 36);
      if (!validUuid(orderId)) {
        return NextResponse.json({ error: "Choose a valid purchase order." }, { status: 400 });
      }
      const company = await db.query(
        `SELECT c.id,c.company_name,cm.role
         FROM user_account_settings s
         JOIN companies c ON c.id=s.active_company_id
         JOIN company_members cm ON cm.company_id=c.id AND cm.user_id=s.user_id AND cm.membership_status='active'
         WHERE s.user_id=$1 AND s.active_account_type='company' AND c.status='active'
         LIMIT 1`,
        [userId],
      );
      const active = company.rows[0];
      if (!active) return NextResponse.json({ error: "Switch to an active Company Account to open an order conversation." }, { status: 403 });

      const client = await db.connect();
      try {
        await client.query("BEGIN");
        const orderResult = await client.query(
          `SELECT id,buyer_company_id,supplier_company_id
           FROM blink_purchase_orders
           WHERE id=$1 AND (buyer_company_id=$2 OR supplier_company_id=$2)
           FOR UPDATE`,
          [orderId, active.id],
        );
        const order = orderResult.rows[0];
        if (!order) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "Purchase order not found or access denied." }, { status: 404 });
        }

        const inserted = await client.query(
          `INSERT INTO blink_conversations(conversation_type,title,purchase_order_id,created_by)
           VALUES('group',$1,$2,$3)
           ON CONFLICT(purchase_order_id) WHERE purchase_order_id IS NOT NULL
           DO NOTHING
           RETURNING id`,
          ["Order " + orderId.slice(0, 8).toUpperCase() + " · Buyer / Supplier", orderId, userId],
        );
        const existing = inserted.rows[0] ? null : await client.query(
          "SELECT id FROM blink_conversations WHERE purchase_order_id=$1 LIMIT 1",
          [orderId],
        );
        const conversationId = inserted.rows[0]?.id || existing?.rows[0]?.id;
        if (!conversationId) throw new Error("Unable to open the order conversation.");

        const participants = await client.query(
          `SELECT DISTINCT user_id,role
           FROM company_members
           WHERE company_id = ANY($1::uuid[])
             AND membership_status='active'
             AND role IN ('owner','admin')`,
          [[order.buyer_company_id, order.supplier_company_id]],
        );
        const memberIds = new Set<number>([userId, ...participants.rows.map((row: any) => Number(row.user_id))]);
        for (const memberId of memberIds) {
          const role = memberId === userId ? "owner" : "member";
          await client.query(
            `INSERT INTO blink_conversation_members(conversation_id,user_id,role)
             VALUES($1,$2,$3) ON CONFLICT(conversation_id,user_id) DO NOTHING`,
            [conversationId, memberId, role],
          );
        }
        await client.query("COMMIT");
        return NextResponse.json({ conversationId, purchaseOrderId: orderId }, { status: inserted.rows[0] ? 201 : 200 });
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    }

    if (action === "createGroup") {
      const title = clean(body.title,160);
      const usernames = Array.isArray(body.usernames)
        ? [...new Set(body.usernames.map((item: unknown) => clean(item,30).toLowerCase()).filter((item: string) => /^[a-z0-9_]{3,30}$/.test(item)))]
        : [];
      if (title.length < 2 || usernames.length < 1 || usernames.length > 20) {
        return NextResponse.json({ error: "Enter a group name and between 1 and 20 valid BLINK usernames." },{status:400});
      }

      const targets = await db.query(
        `SELECT p.user_id,p.username,p.visibility
         FROM personal_profiles p
         WHERE LOWER(p.username)=ANY($1::text[])`,
        [usernames],
      );
      if (targets.rows.length !== usernames.length) {
        return NextResponse.json({ error: "One or more BLINK usernames could not be found." },{status:404});
      }
      const targetIds = targets.rows.map((row: any) => Number(row.user_id));
      if (targetIds.includes(userId)) return NextResponse.json({ error: "Do not include your own username in the member list." },{status:400});

      for (const row of targets.rows) {
        if (!(await db.query(
          `SELECT 1 FROM user_connections
           WHERE status='accepted'
             AND user_low_id=LEAST($1,$2)
             AND user_high_id=GREATEST($1,$2)
           LIMIT 1`,
          [userId,row.user_id],
        )).rows[0]) {
          return NextResponse.json({ error: "Group members must accept a connection request before being added." },{status:403});
        }
        if (await isBlocked(userId,Number(row.user_id))) {
          return NextResponse.json({ error: "A blocked account cannot be added to this group." },{status:403});
        }
      }

      const client = await db.connect();
      try {
        await client.query("BEGIN");
        const created = await client.query(
          "INSERT INTO blink_conversations(conversation_type,title,created_by) VALUES('group',$1,$2) RETURNING id",
          [title,userId],
        );
        const conversationId = created.rows[0].id;
        const allIds = [userId,...targetIds];
        for (const memberId of allIds) {
          await client.query(
            "INSERT INTO blink_conversation_members(conversation_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
            [conversationId,memberId,memberId===userId?"owner":"member"],
          );
        }
        await client.query("COMMIT");
        return NextResponse.json({ conversationId },{status:201});
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    }

    if (action === "createBusinessConversation") {
      const targetPublicId = clean(body.companyPublicId, 40).toUpperCase();
      if (!/^BLIN9-C-[A-F0-9]{12}$/.test(targetPublicId)) {
        return NextResponse.json({ error: "Enter a valid external Company BLIN9 ID." }, { status: 400 });
      }
      const own = await db.query(
        `SELECT c.id,c.company_name,cm.role
         FROM company_members cm JOIN companies c ON c.id=cm.company_id
         LEFT JOIN user_account_settings settings ON settings.user_id=cm.user_id
         WHERE cm.user_id=$1 AND cm.membership_status='active'
           AND cm.role IN ('owner','admin') AND c.status='active'
         ORDER BY CASE WHEN c.id=settings.active_company_id THEN 0 ELSE 1 END,c.company_name LIMIT 1`,
        [userId],
      );
      const ownCompany = own.rows[0];
      if (!ownCompany) return NextResponse.json({ error: "An active company Owner/Admin role is required to start Business Chat." }, { status: 403 });
      const target = await db.query("SELECT id,company_name FROM companies WHERE public_id=$1 AND status='active' LIMIT 1",[targetPublicId]);
      const otherCompany = target.rows[0];
      if (!otherCompany) return NextResponse.json({ error: "The external company was not found." }, { status: 404 });
      if (String(ownCompany.id) === String(otherCompany.id)) return NextResponse.json({ error: "Choose another company. Use internal Company Chat for your own team." }, { status: 400 });
      const pair = [String(ownCompany.id),String(otherCompany.id)].sort();
      const businessKey = pair.join(":");
      const client = await db.connect();
      try {
        await client.query("BEGIN");
        const created = await client.query(
          `INSERT INTO blink_conversations(conversation_type,title,business_key,created_by)
           VALUES('business',$1,$2,$3)
           ON CONFLICT(business_key) WHERE conversation_type='business' AND business_key IS NOT NULL DO NOTHING RETURNING id`,
          [ownCompany.company_name + " ↔ " + otherCompany.company_name,businessKey,userId],
        );
        const existing = created.rows[0] ? null : await client.query("SELECT id FROM blink_conversations WHERE conversation_type='business' AND business_key=$1 LIMIT 1",[businessKey]);
        const conversationId = created.rows[0]?.id || existing?.rows[0]?.id;
        if (!conversationId) throw new Error("Unable to create Business Chat.");
        for (const companyId of pair) {
          await client.query("INSERT INTO blink_business_conversation_companies(conversation_id,company_id,added_by_user_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",[conversationId,companyId,userId]);
        }
        const participants = await client.query(
          `SELECT DISTINCT cm.user_id,cm.role FROM company_members cm
           WHERE cm.company_id=ANY($1::uuid[]) AND cm.membership_status='active' AND cm.role IN ('owner','admin')`,
          [pair],
        );
        for (const member of participants.rows) {
          await client.query(
            `INSERT INTO blink_conversation_members(conversation_id,user_id,role) VALUES($1,$2,$3)
             ON CONFLICT(conversation_id,user_id) DO UPDATE SET role=EXCLUDED.role`,
            [conversationId,member.user_id,member.role==='owner'?'owner':'admin'],
          );
        }
        await client.query("COMMIT");
        return NextResponse.json({ conversationId, businessChat: true }, { status: created.rows[0] ? 201 : 200 });
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally { client.release(); }
    }

    if (action === "createCompany") {
      const company = await db.query(
        `SELECT c.id,c.company_name,cm.role
         FROM user_account_settings s
         JOIN companies c ON c.id=s.active_company_id
         JOIN company_members cm ON cm.company_id=c.id AND cm.user_id=s.user_id AND cm.membership_status='active'
         WHERE s.user_id=$1 AND s.active_account_type='company' AND c.status='active'
         LIMIT 1`,
        [userId],
      );
      const companyRow = company.rows[0];
      if (!companyRow || !["owner","admin"].includes(companyRow.role)) {
        return NextResponse.json({ error: "Switch to a Company Account and use an Owner/Admin role to create a company conversation." },{status:403});
      }

      const members = await db.query(
        "SELECT user_id,role FROM company_members WHERE company_id=$1 AND membership_status='active'",
        [companyRow.id],
      );
      const client = await db.connect();
      try {
        await client.query("BEGIN");
        const created = await client.query(
          `INSERT INTO blink_conversations(conversation_type,title,company_id,created_by)
           VALUES('company',$1,$2,$3)
           ON CONFLICT(company_id) WHERE conversation_type='company' AND company_id IS NOT NULL
           DO NOTHING
           RETURNING id`,
          [companyRow.company_name,companyRow.id,userId],
        );
        const existing = created.rows[0]
          ? null
          : await client.query(
              "SELECT id FROM blink_conversations WHERE company_id=$1 AND conversation_type='company' LIMIT 1",
              [companyRow.id],
            );
        const conversationId = created.rows[0]?.id || existing?.rows[0]?.id;
        if (!conversationId) throw new Error("Unable to open company conversation.");
        await client.query(
          `DELETE FROM blink_conversation_members cm
           WHERE cm.conversation_id=$1
             AND NOT EXISTS (
               SELECT 1 FROM company_members active_member
               WHERE active_member.company_id=$2
                 AND active_member.user_id=cm.user_id
                 AND active_member.membership_status='active'
             )`,
          [conversationId,companyRow.id],
        );
        for (const member of members.rows) {
          await client.query(
            "INSERT INTO blink_conversation_members(conversation_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
            [conversationId,member.user_id,member.role==="owner"?"owner":member.role==="admin"?"admin":"member"],
          );
        }
        await client.query("COMMIT");
        return NextResponse.json({ conversationId },{status:201});
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    }

    if (action === "createCircleConversation" || action === "createHubConversation") {
      const entityId = clean(action === "createCircleConversation" ? body.circleId : body.hubId, 36);
      if (!validUuid(entityId)) {
        return NextResponse.json({ error: "Choose a valid Circle or Hub." }, { status: 400 });
      }

      const isCircle = action === "createCircleConversation";
      const entity = isCircle
        ? await db.query(
            "SELECT id,name FROM blink_circles WHERE id=$1 LIMIT 1",
            [entityId],
          )
        : await db.query(
            "SELECT id,name FROM blink_hubs WHERE id=$1 LIMIT 1",
            [entityId],
          );
      if (!entity.rows[0]) return NextResponse.json({ error: "Circle or Hub not found." }, { status: 404 });

      const activeMembers = isCircle
        ? await db.query(
            "SELECT user_id,role FROM blink_circle_members WHERE circle_id=$1 AND status='active'",
            [entityId],
          )
        : await db.query(
            "SELECT user_id,role FROM blink_hub_members WHERE hub_id=$1",
            [entityId],
          );
      const memberIds = [...new Set<number>(activeMembers.rows.map((row: any) => Number(row.user_id)))];
      if (!memberIds.includes(userId)) {
        return NextResponse.json({ error: "Only active Circle or Hub members can open its shared Chat." }, { status: 403 });
      }

      const client = await db.connect();
      try {
        await client.query("BEGIN");
        const inserted = isCircle
          ? await client.query(
              `INSERT INTO blink_conversations(conversation_type,title,circle_id,created_by)
               VALUES('group',$1,$2,$3)
               ON CONFLICT(circle_id) WHERE circle_id IS NOT NULL DO NOTHING
               RETURNING id`,
              ["Circle · " + entity.rows[0].name, entityId, userId],
            )
          : await client.query(
              `INSERT INTO blink_conversations(conversation_type,title,hub_id,created_by)
               VALUES('group',$1,$2,$3)
               ON CONFLICT(hub_id) WHERE hub_id IS NOT NULL DO NOTHING
               RETURNING id`,
              ["Hub · " + entity.rows[0].name, entityId, userId],
            );
        const existing = inserted.rows[0] ? null : await client.query(
          isCircle
            ? "SELECT id FROM blink_conversations WHERE circle_id=$1 LIMIT 1"
            : "SELECT id FROM blink_conversations WHERE hub_id=$1 LIMIT 1",
          [entityId],
        );
        const conversationId = inserted.rows[0]?.id || existing?.rows[0]?.id;
        if (!conversationId) throw new Error("Unable to open the shared Circle/Hub Chat.");

        await client.query(
          `DELETE FROM blink_conversation_members cm
           WHERE cm.conversation_id=$1
             AND NOT (cm.user_id = ANY($2::int[]))`,
          [conversationId, memberIds],
        );
        for (const row of activeMembers.rows) {
          const memberId = Number(row.user_id);
          const role = isCircle
            ? row.role === "owner" ? "owner" : row.role === "moderator" ? "admin" : "member"
            : row.role === "owner" ? "owner" : row.role === "admin" ? "admin" : "member";
          await client.query(
            `INSERT INTO blink_conversation_members(conversation_id,user_id,role)
             VALUES($1,$2,$3)
             ON CONFLICT(conversation_id,user_id) DO UPDATE SET role=EXCLUDED.role`,
            [conversationId, memberId, role],
          );
        }
        await client.query("COMMIT");
        return NextResponse.json({ conversationId, linkedType: isCircle ? "circle" : "hub" }, { status: inserted.rows[0] ? 201 : 200 });
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    }

    if (action === "message") {
      const conversationId = clean(body.conversationId,36);
      const content = clean(body.content,5000);
      if (!validUuid(conversationId) || !content) {
        return NextResponse.json({ error: "Choose a conversation and enter a message." },{status:400});
      }
      if (!(await isMember(conversationId,userId))) {
        return NextResponse.json({ error: "Conversation access denied." },{status:403});
      }

      const conversation = await db.query(
        "SELECT conversation_type FROM blink_conversations WHERE id=$1",
        [conversationId],
      );
      if (conversation.rows[0]?.conversation_type === "direct") {
        const other = await db.query(
          "SELECT user_id FROM blink_conversation_members WHERE conversation_id=$1 AND user_id<>$2 LIMIT 1",
          [conversationId,userId],
        );
        if (other.rows[0] && await isBlocked(userId,Number(other.rows[0].user_id))) {
          return NextResponse.json({ error: "Messaging is unavailable because one account has blocked the other." },{status:403});
        }
      }

      let senderCompanyId: string | null = null;
      if (conversation.rows[0]?.conversation_type === "business") {
        const senderCompany = await db.query(
          `SELECT bc.company_id FROM blink_business_conversation_companies bc
           JOIN company_members cm ON cm.company_id=bc.company_id
           LEFT JOIN user_account_settings settings ON settings.user_id=cm.user_id
           WHERE bc.conversation_id=$1 AND cm.user_id=$2 AND cm.membership_status='active'
           ORDER BY CASE WHEN bc.company_id=settings.active_company_id THEN 0 ELSE 1 END LIMIT 1`,
          [conversationId,userId],
        );
        senderCompanyId = senderCompany.rows[0]?.company_id || null;
        if (!senderCompanyId) return NextResponse.json({ error: "An active company membership is required to send this Business message." }, { status: 403 });
      }
      const result = await db.query(
        "INSERT INTO blink_messages(conversation_id,sender_id,sender_company_id,content) VALUES($1,$2,$3,$4) RETURNING id,created_at",
        [conversationId,userId,senderCompanyId,content],
      );
      await db.query(
        "UPDATE blink_conversations SET last_message_at=NOW(),updated_at=NOW() WHERE id=$1",
        [conversationId],
      );
      await notifyMembers(conversationId,userId,result.rows[0].id,content);
      return NextResponse.json({ message:result.rows[0] },{status:201});
    }

    if (action === "react") {
      const messageId = clean(body.messageId,36);
      const reaction = clean(body.reaction,16);
      if (!validUuid(messageId) || !["like","love","laugh","wow","sad","celebrate"].includes(reaction)) {
        return NextResponse.json({ error: "Invalid message reaction." },{status:400});
      }
      const message = await db.query(
        "SELECT conversation_id FROM blink_messages WHERE id=$1 AND deleted_at IS NULL",
        [messageId],
      );
      if (!message.rows[0] || !(await isMember(message.rows[0].conversation_id,userId))) {
        return NextResponse.json({ error: "Message not found or access denied." },{status:404});
      }
      const result = await db.query(
        `INSERT INTO blink_message_reactions(message_id,user_id,reaction)
         VALUES($1,$2,$3)
         ON CONFLICT(message_id,user_id) DO UPDATE SET reaction=EXCLUDED.reaction,created_at=NOW()
         RETURNING message_id,reaction`,
        [messageId,userId,reaction],
      );
      if (!result.rows[0]) return NextResponse.json({ error: "Message not found or access denied." },{status:404});
      return NextResponse.json({ success:true,reaction });
    }

    if (action === "blockUser") {
      const targetUserId = Number(body.userId);
      if (!Number.isSafeInteger(targetUserId) || targetUserId <= 0 || targetUserId === userId) {
        return NextResponse.json({ error: "Invalid user to block." },{status:400});
      }
      await db.query(
        "INSERT INTO blink_conversation_blocks(blocker_user_id,blocked_user_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [userId,targetUserId],
      );
      return NextResponse.json({ success:true });
    }

    if (action === "unblockUser") {
      const targetUserId = Number(body.userId);
      if (!Number.isSafeInteger(targetUserId) || targetUserId <= 0) {
        return NextResponse.json({ error: "Invalid user to unblock." },{status:400});
      }
      await db.query(
        "DELETE FROM blink_conversation_blocks WHERE blocker_user_id=$1 AND blocked_user_id=$2",
        [userId,targetUserId],
      );
      return NextResponse.json({ success:true });
    }

    if (action === "reportMessage") {
      const messageId = clean(body.messageId,36);
      const reason = clean(body.reason,32);
      const details = clean(body.details,1000);
      if (!validUuid(messageId) || !["spam","harassment","illegal","other"].includes(reason)) {
        return NextResponse.json({ error: "Invalid message report." },{status:400});
      }
      const message = await db.query(
        "SELECT conversation_id FROM blink_messages WHERE id=$1",
        [messageId],
      );
      if (!message.rows[0] || !(await isMember(message.rows[0].conversation_id,userId))) {
        return NextResponse.json({ error: "Message not found or access denied." },{status:404});
      }
      const result = await db.query(
        `INSERT INTO blink_message_reports(message_id,reporter_user_id,reason,details)
         VALUES($1,$2,$3,$4)
         ON CONFLICT(message_id,reporter_user_id) DO NOTHING
         RETURNING id`,
        [messageId,userId,reason,details||null],
      );
      return NextResponse.json({ success:true, alreadyReported:!result.rows[0] },{status:result.rows[0]?201:200});
    }

    return NextResponse.json({ error: "Unknown Chat action." },{status:400});
  } catch (error) {
    console.error("POST /api/chat:", error);
    return NextResponse.json({ error: "Unable to complete Chat action." },{status:500});
  }
}

export async function PATCH(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." },{status:401});

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request body." },{status:400});
  }

  const action = clean(body.action,24);

  try {
    if (action === "read") {
      const conversationId = clean(body.conversationId,36);
      if (!validUuid(conversationId) || !(await isMember(conversationId,userId))) {
        return NextResponse.json({ error: "Conversation not found or access denied." },{status:404});
      }
      await db.query(
        "UPDATE blink_conversation_members SET last_read_at=NOW() WHERE conversation_id=$1 AND user_id=$2",
        [conversationId,userId],
      );
      return NextResponse.json({ success:true });
    }

    if (action === "editMessage") {
      const messageId = clean(body.messageId,36);
      const content = clean(body.content,5000);
      if (!validUuid(messageId) || !content) {
        return NextResponse.json({ error: "Enter a valid message and non-empty text." },{status:400});
      }
      const message = await db.query(
        "SELECT conversation_id,sender_id FROM blink_messages WHERE id=$1 AND deleted_at IS NULL",
        [messageId],
      );
      if (!message.rows[0] || Number(message.rows[0].sender_id)!==userId ||
          !(await isMember(message.rows[0].conversation_id,userId))) {
        return NextResponse.json({ error: "Message not found or cannot be edited." },{status:404});
      }
      const result = await db.query(
        "UPDATE blink_messages SET content=$2,edited_at=NOW() WHERE id=$1 RETURNING id,content,edited_at",
        [messageId,content],
      );
      if (!result.rows[0]) return NextResponse.json({ error: "Message not found or cannot be edited." },{status:404});
      return NextResponse.json({ message:result.rows[0] });
    }

    return NextResponse.json({ error: "Unknown Chat update." },{status:400});
  } catch (error) {
    console.error("PATCH /api/chat:",error);
    return NextResponse.json({ error: "Unable to update Chat." },{status:500});
  }
}

export async function DELETE(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." },{status:401});
  const messageId = clean(request.nextUrl.searchParams.get("messageId"),36);
  if (!validUuid(messageId)) return NextResponse.json({ error: "Invalid message ID." },{status:400});

  try {
    const message = await db.query(
      "SELECT conversation_id,sender_id FROM blink_messages WHERE id=$1 AND deleted_at IS NULL",
      [messageId],
    );
    if (!message.rows[0] || Number(message.rows[0].sender_id)!==userId ||
        !(await isMember(message.rows[0].conversation_id,userId))) {
      return NextResponse.json({ error: "Message not found or cannot be removed." },{status:404});
    }
    const result = await db.query(
      "UPDATE blink_messages SET deleted_at=NOW() WHERE id=$1 RETURNING id",
      [messageId],
    );
    if (!result.rows[0]) return NextResponse.json({ error: "Message not found or cannot be removed." },{status:404});
    return NextResponse.json({ success:true });
  } catch (error) {
    console.error("DELETE /api/chat:",error);
    return NextResponse.json({ error: "Unable to remove message." },{status:500});
  }
}
