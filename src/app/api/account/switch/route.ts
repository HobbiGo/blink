
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await auth();
  const userId = Number(session?.user?.id);

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  let body: { type?: string; companyId?: string };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 }
    );
  }

  if (body.type !== "personal") {
    return NextResponse.json(
      { error: "BLIN9 supports Personal Accounts only." },
      { status: 403 }
    );
  }

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      `INSERT INTO user_account_settings (
         user_id,
         active_account_type,
         active_company_id
       )
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id)
       DO UPDATE SET
         active_account_type = EXCLUDED.active_account_type,
         active_company_id = EXCLUDED.active_company_id,
         updated_at = NOW()`,
      [userId, "personal", null]
    );

    await client.query("COMMIT");

    return NextResponse.json({
      success: true,
      activeAccount: {
        type: "personal",
        companyId: null,
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Account switch error:", error);

    return NextResponse.json(
      { error: "Unable to switch account" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
