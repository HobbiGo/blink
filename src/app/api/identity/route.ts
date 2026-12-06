import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
    const userId = Number(session?.user?.id);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const [personal, companies] = await Promise.all([
      db.query(
        `SELECT public_id, full_name, username, avatar_url, visibility
         FROM personal_profiles WHERE user_id = $1 LIMIT 1`,
        [userId],
      ),
      db.query(
        `SELECT c.public_id, c.company_name, c.logo_url, c.slug,
                cm.role, cm.membership_status
         FROM company_members cm
         JOIN companies c ON c.id = cm.company_id
         WHERE cm.user_id = $1 AND cm.membership_status = 'active'
           AND c.status = 'active'
         ORDER BY c.company_name ASC`,
        [userId],
      ),
    ]);

    return NextResponse.json({
      success: true,
      personal: personal.rows[0] ?? null,
      companies: companies.rows,
    });
  } catch (error) {
    console.error("GET /api/identity:", error);
    return NextResponse.json({ error: "Unable to load BLIN9 identities." }, { status: 500 });
  }
}
