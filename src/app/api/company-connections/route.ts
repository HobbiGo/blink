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
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const view = request.nextUrl.searchParams.get("view") || "incoming";
  if (!["incoming", "outgoing", "connections"].includes(view)) {
    return NextResponse.json({ error: "Invalid view." }, { status: 400 });
  }

  try {
    const result = view === "outgoing"
      ? await db.query(
          `SELECT cc.id AS request_id, cc.status, cc.created_at, cc.updated_at,
                  c.public_id, c.company_name, c.logo_url, c.industry, c.city, c.country
           FROM company_connections cc
           JOIN companies c ON c.id = cc.company_id
           WHERE cc.requester_user_id = $1 AND cc.status = 'pending'
           ORDER BY cc.created_at DESC LIMIT 100`,
          [userId],
        )
      : await db.query(
          `SELECT cc.id AS request_id, cc.status, cc.created_at, cc.updated_at,
                  cc.requester_user_id, c.public_id, c.company_name, c.logo_url,
                  c.industry, c.city, c.country,
                  COALESCE(pp.full_name, u.name, 'BLIN9 Member') AS requester_name,
                  pp.username
           FROM company_connections cc
           JOIN companies c ON c.id = cc.company_id
           LEFT JOIN users u ON u.id = cc.requester_user_id
           LEFT JOIN personal_profiles pp ON pp.user_id = cc.requester_user_id
           JOIN company_members cm ON cm.company_id = c.id
           WHERE cm.user_id = $1 AND cm.membership_status = 'active'
             AND cm.role IN ('owner', 'admin')
             AND cc.status = ${view === "connections" ? "'accepted'" : "'pending'"}
           ORDER BY cc.updated_at DESC LIMIT 100`,
          [userId],
        );

    return NextResponse.json({ success: true, requests: result.rows });
  } catch (error) {
    console.error("GET /api/company-connections:", error);
    return NextResponse.json({ error: "Unable to load company connection requests." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const publicId = typeof body?.companyPublicId === "string" ? body.companyPublicId.trim().toUpperCase() : "";
  if (!/^BLIN9-C-[A-F0-9]{12}$/.test(publicId)) {
    return NextResponse.json({ error: "Enter a valid Company BLIN9 ID." }, { status: 400 });
  }

  try {
    const company = await db.query(
      "SELECT id FROM companies WHERE public_id = $1 AND status = 'active' LIMIT 1",
      [publicId],
    );
    if (!company.rows[0]) return NextResponse.json({ error: "Company not found." }, { status: 404 });
    const companyId = company.rows[0].id;

    const ownMembership = await db.query(
      "SELECT 1 FROM company_members WHERE company_id = $1 AND user_id = $2 AND membership_status = 'active' LIMIT 1",
      [companyId, userId],
    );
    if (ownMembership.rows[0]) return NextResponse.json({ error: "You are already a member of this company." }, { status: 409 });

    const existing = await db.query(
      "SELECT id, status FROM company_connections WHERE company_id = $1 AND requester_user_id = $2 LIMIT 1",
      [companyId, userId],
    );
    if (existing.rows[0]?.status === "pending") return NextResponse.json({ error: "A request is already pending." }, { status: 409 });
    if (existing.rows[0]?.status === "accepted") return NextResponse.json({ error: "This company connection already exists." }, { status: 409 });

    if (existing.rows[0]) {
      await db.query(
        "UPDATE company_connections SET status = 'pending', updated_at = NOW(), responded_at = NULL WHERE id = $1",
        [existing.rows[0].id],
      );
    } else {
      await db.query(
        "INSERT INTO company_connections (company_id, requester_user_id) VALUES ($1, $2)",
        [companyId, userId],
      );
    }

    return NextResponse.json({ success: true, message: "Company connection request sent." }, { status: 201 });
  } catch (error) {
    console.error("POST /api/company-connections:", error);
    return NextResponse.json({ error: "Unable to send company connection request." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const requestId = typeof body?.requestId === "string" ? body.requestId : "";
  const action = body?.action;
  if (!/^[0-9a-f-]{36}$/i.test(requestId) || !["accept", "decline"].includes(action)) {
    return NextResponse.json({ error: "Invalid company connection response." }, { status: 400 });
  }

  try {
    const result = await db.query(
      `UPDATE company_connections cc
       SET status = $1, updated_at = NOW(), responded_at = NOW()
       WHERE cc.id = $2 AND cc.status = 'pending'
         AND EXISTS (
           SELECT 1 FROM company_members cm
           WHERE cm.company_id = cc.company_id AND cm.user_id = $3
             AND cm.membership_status = 'active' AND cm.role IN ('owner', 'admin')
         )
       RETURNING cc.id`,
      [action === "accept" ? "accepted" : "declined", requestId, userId],
    );
    if (!result.rows[0]) return NextResponse.json({ error: "Request not found or you do not have permission." }, { status: 404 });
    return NextResponse.json({ success: true, status: action === "accept" ? "accepted" : "declined" });
  } catch (error) {
    console.error("PATCH /api/company-connections:", error);
    return NextResponse.json({ error: "Unable to respond to company connection request." }, { status: 500 });
  }
}
