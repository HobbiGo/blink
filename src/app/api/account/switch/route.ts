import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/**
 * BLIN9 is a Personal Account social platform.
 * Keep this endpoint for compatibility with older clients, but never
 * activate company/org contexts.
 */
export async function POST() {
  const session = await auth();
  const userId = Number(session?.user?.id);

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await db.query(
      `INSERT INTO user_account_settings (
         user_id,
         active_account_type,
         active_company_id
       )
       VALUES ($1, 'personal', NULL)
       ON CONFLICT (user_id)
       DO UPDATE SET
         active_account_type = 'personal',
         active_company_id = NULL,
         updated_at = NOW()`,
      [userId]
    );

    return NextResponse.json({
      success: true,
      activeAccount: { type: "personal", companyId: null },
    });
  } catch (error) {
    console.error("Personal account selection error:", error);
    return NextResponse.json(
      { error: "Unable to select Personal Account." },
      { status: 500 }
    );
  }
}
