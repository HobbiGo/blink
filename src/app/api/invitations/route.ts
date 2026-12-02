
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getUserId(): Promise<number | null> {
  const session = await auth();
  const rawId = session?.user?.id;

  if (!rawId) return null;

  const userId = Number(rawId);

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return null;
  }

  return userId;
}

// GET: List invitations received by the logged-in user.
export async function GET() {
  try {
    const userId = await getUserId();

    if (!userId) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const result = await db.query(
      `
      SELECT
        cm.id AS invitation_id,
        cm.company_id,
        cm.role,
        cm.membership_status,
        cm.created_at AS invited_at,

        c.company_name,
        c.slug AS company_slug,
        c.industry,
        c.logo_url,
        c.city,
        c.country,

        inviter.name AS invited_by_name

      FROM company_members cm

      INNER JOIN companies c
        ON c.id = cm.company_id

      LEFT JOIN users inviter
        ON inviter.id = cm.invited_by

      WHERE
        cm.user_id = $1
        AND cm.membership_status = 'invited'
        AND c.status = 'active'

      ORDER BY cm.created_at DESC
      `,
      [userId]
    );

    return NextResponse.json({
      success: true,
      invitations: result.rows,
    });
  } catch (error) {
    console.error("GET /api/invitations error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to load invitations" },
      { status: 500 }
    );
  }
}

// PATCH: Accept or decline an invitation.
export async function PATCH(request: NextRequest) {
  try {
    const userId = await getUserId();

    if (!userId) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid JSON body" },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, message: "Invalid request body" },
        { status: 400 }
      );
    }

    const data = body as Record<string, unknown>;

    const invitationId =
      typeof data.invitation_id === "string"
        ? data.invitation_id.trim()
        : "";

    const action = data.action;

    if (!UUID_REGEX.test(invitationId)) {
      return NextResponse.json(
        { success: false, message: "Invalid invitation ID" },
        { status: 400 }
      );
    }

    if (action !== "accept" && action !== "reject") {
      return NextResponse.json(
        {
          success: false,
          message: "Action must be accept or reject",
        },
        { status: 400 }
      );
    }

    if (action === "accept") {
      const result = await db.query(
        `
        UPDATE company_members cm

        SET
          membership_status = 'active',
          joined_at = NOW(),
          updated_at = NOW()

        FROM companies c

        WHERE
          cm.id = $1::uuid
          AND cm.user_id = $2
          AND cm.membership_status = 'invited'
          AND c.id = cm.company_id
          AND c.status = 'active'

        RETURNING
          cm.id,
          cm.company_id,
          cm.user_id,
          cm.role,
          cm.membership_status,
          cm.joined_at
        `,
        [invitationId, userId]
      );

      if (result.rowCount === 0) {
        return NextResponse.json(
          {
            success: false,
            message: "Invitation not found or no longer available",
          },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Invitation accepted successfully",
        invitation: result.rows[0],
      });
    }

    // Declining removes the pending membership invitation.
    // The current schema does not have a rejected status.
    const result = await db.query(
      `
      DELETE FROM company_members cm

      USING companies c

      WHERE
        cm.id = $1::uuid
        AND cm.user_id = $2
        AND cm.membership_status = 'invited'
        AND c.id = cm.company_id
        AND c.status = 'active'

      RETURNING
        cm.id,
        cm.company_id
      `,
      [invitationId, userId]
    );

    if (result.rowCount === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Invitation not found or no longer available",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Invitation declined successfully",
    });
  } catch (error) {
    console.error("PATCH /api/invitations error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to process invitation" },
      { status: 500 }
    );
  }
}
