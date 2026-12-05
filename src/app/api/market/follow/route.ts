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

function validUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function POST(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const companyId = body && typeof body === "object" ? body.companyId : null;
  if (!validUuid(companyId)) return NextResponse.json({ error: "Choose a valid supplier company." }, { status: 400 });

  try {
    const supplier = await db.query(
      "SELECT id FROM companies WHERE id = $1 AND status = 'active'",
      [companyId],
    );
    if (!supplier.rows[0]) return NextResponse.json({ error: "Supplier company is unavailable." }, { status: 404 });

    await db.query(
      `INSERT INTO feed_follows (follower_user_id, target_type, target_company_id)
       VALUES ($1, 'company', $2)
       ON CONFLICT (follower_user_id, target_company_id)
       WHERE target_type = 'company'
       DO NOTHING`,
      [userId, companyId],
    );
    return NextResponse.json({ success: true, following: true });
  } catch (error) {
    console.error("POST /api/market/follow:", error);
    return NextResponse.json({ error: "Unable to follow this supplier." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const companyId = body && typeof body === "object" ? body.companyId : null;
  if (!validUuid(companyId)) return NextResponse.json({ error: "Choose a valid supplier company." }, { status: 400 });

  try {
    await db.query(
      "DELETE FROM feed_follows WHERE follower_user_id = $1 AND target_type = 'company' AND target_company_id = $2",
      [userId, companyId],
    );
    return NextResponse.json({ success: true, following: false });
  } catch (error) {
    console.error("DELETE /api/market/follow:", error);
    return NextResponse.json({ error: "Unable to unfollow this supplier." }, { status: 500 });
  }
}
