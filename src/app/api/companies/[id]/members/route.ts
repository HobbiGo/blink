
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

export const runtime = "nodejs";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Context = {
  params: Promise<{ id: string }>;
};

async function getUserId() {
  const session = await auth();
  const userId = Number(session?.user?.id);

  return Number.isSafeInteger(userId) && userId > 0
    ? userId
    : null;
}

async function getCompanyAccess(
  companyId: string,
  userId: number
) {
  const result = await db.query(
    `SELECT cm.role
     FROM company_members cm
     JOIN companies c
       ON c.id = cm.company_id
     JOIN user_account_settings uas
       ON uas.user_id = cm.user_id
     WHERE cm.company_id = $1
       AND cm.user_id = $2
       AND cm.membership_status = 'active'
       AND c.status = 'active'
       AND (
         uas.active_account_type = 'personal'
         OR (
           uas.active_account_type = 'company'
           AND uas.active_company_id = c.id
         )
       )
     LIMIT 1`,
    [companyId, userId]
  );

  return result.rows[0] || null;
}

async function getCompanyId(context: Context) {
  const { id } = await context.params;

  return UUID_REGEX.test(id) ? id : null;
}

// GET: List company members
export async function GET(
  _request: Request,
  context: Context
) {
  try {
    const userId = await getUserId();

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const companyId = await getCompanyId(context);

    if (!companyId) {
      return NextResponse.json(
        { error: "Invalid company ID" },
        { status: 400 }
      );
    }

    const access = await getCompanyAccess(companyId, userId);

    if (!access || !["owner", "admin"].includes(access.role)) {
      return NextResponse.json(
        { error: "Company management permission denied" },
        { status: 403 }
      );
    }

    const result = await db.query(
      `SELECT
         cm.id,
         cm.user_id,
         cm.role,
         cm.membership_status,
         cm.joined_at,
         cm.created_at,
         u.name,
         u.email,
         u.image,
         inviter.name AS invited_by_name
       FROM company_members cm
       JOIN users u
         ON u.id = cm.user_id
       LEFT JOIN users inviter
         ON inviter.id = cm.invited_by
       WHERE cm.company_id = $1
       ORDER BY
         CASE cm.role
           WHEN 'owner' THEN 1
           WHEN 'admin' THEN 2
           ELSE 3
         END,
         cm.created_at ASC`,
      [companyId]
    );

    return NextResponse.json({
      success: true,
      members: result.rows,
    });
  } catch (error) {
    console.error("GET company members:", error);

    return NextResponse.json(
      { error: "Unable to retrieve company members" },
      { status: 500 }
    );
  }
}

// POST: Invite an existing BLIN9 user
export async function POST(
  request: Request,
  context: Context
) {
  try {
    const userId = await getUserId();

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const companyId = await getCompanyId(context);

    if (!companyId) {
      return NextResponse.json(
        { error: "Invalid company ID" },
        { status: 400 }
      );
    }

    const access = await getCompanyAccess(companyId, userId);

    if (!access || !["owner", "admin"].includes(access.role)) {
      return NextResponse.json(
        { error: "Company management permission denied" },
        { status: 403 }
      );
    }

    let body: Record<string, unknown>;

    try {
      body = await request.json();

      if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new Error("Invalid body");
      }
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400 }
      );
    }

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const requestedRole =
      typeof body.role === "string"
        ? body.role.trim().toLowerCase()
        : "member";

    if (
      !email ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return NextResponse.json(
        { error: "A valid email address is required" },
        { status: 400 }
      );
    }

    if (!["admin", "member"].includes(requestedRole)) {
      return NextResponse.json(
        { error: "Invalid invitation role" },
        { status: 400 }
      );
    }

    if (access.role === "admin" && requestedRole !== "member") {
      return NextResponse.json(
        { error: "Admins can only invite members" },
        { status: 403 }
      );
    }

    const targetResult = await db.query(
      `SELECT id, name, email
       FROM users
       WHERE LOWER(email) = $1
       LIMIT 2`,
      [email]
    );

    if (targetResult.rows.length === 0) {
      return NextResponse.json(
        {
          error:
            "No BLIN9 account was found with this email address",
        },
        { status: 404 }
      );
    }

    if (targetResult.rows.length > 1) {
      return NextResponse.json(
        { error: "Email account requires administrator review" },
        { status: 409 }
      );
    }

    const target = targetResult.rows[0];

    if (Number(target.id) === userId) {
      return NextResponse.json(
        { error: "You cannot invite yourself" },
        { status: 400 }
      );
    }

    const existing = await db.query(
      `SELECT id, membership_status
       FROM company_members
       WHERE company_id = $1
         AND user_id = $2
       LIMIT 1`,
      [companyId, target.id]
    );

    if (existing.rows[0]) {
      return NextResponse.json(
        {
          error: "This user already has a company membership",
          membership_status: existing.rows[0].membership_status,
        },
        { status: 409 }
      );
    }

    const result = await db.query(
      `INSERT INTO company_members (
         company_id,
         user_id,
         role,
         membership_status,
         invited_by,
         joined_at,
         created_at,
         updated_at
       )
       VALUES ($1, $2, $3, 'invited', $4, NULL, NOW(), NOW())
       RETURNING
         id,
         company_id,
         user_id,
         role,
         membership_status,
         invited_by,
         created_at`,
      [companyId, target.id, requestedRole, userId]
    );

    try {
      const companyResult = await db.query(
        "SELECT company_name FROM companies WHERE id = $1 LIMIT 1",
        [companyId]
      );
      const companyName = companyResult.rows[0]?.company_name || "a company";
      await createNotification({
        recipientId: Number(target.id),
        actorId: userId,
        eventType: "company.invitation_received",
        title: "Company invitation received",
        body: "You have been invited to join " + companyName + ".",
        actionUrl: "/invitations",
        entityType: "company",
        entityId: companyId,
        idempotencyKey: "company-invitation:" + String(result.rows[0].id),
      });
    } catch (notificationError) {
      console.error("Company invitation notification:", notificationError);
    }

    return NextResponse.json(
      {
        success: true,
        message: "Company invitation created successfully",
        member: {
          ...result.rows[0],
          name: target.name,
          email: target.email,
        },
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const dbError = error as { code?: string };

    if (dbError.code === "23505") {
      return NextResponse.json(
        { error: "This user already has a company membership" },
        { status: 409 }
      );
    }

    console.error("POST company invitation:", error);

    return NextResponse.json(
      { error: "Unable to create company invitation" },
      { status: 500 }
    );
  }
}
