
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

  if (!["personal", "company"].includes(body.type ?? "")) {
    return NextResponse.json(
      { error: "Invalid account type" },
      { status: 400 }
    );
  }

  if (
    body.type === "company" &&
    !UUID_REGEX.test(body.companyId ?? "")
  ) {
    return NextResponse.json(
      { error: "A valid company ID is required" },
      { status: 400 }
    );
  }

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    if (body.type === "company") {
      const membership = await client.query(
        `SELECT c.id
         FROM companies c
         JOIN company_members cm
           ON cm.company_id = c.id
         WHERE c.id = $1
           AND cm.user_id = $2
           AND cm.membership_status = 'active'
           AND c.status = 'active'
         FOR UPDATE OF cm`,
        [body.companyId, userId]
      );

      if (membership.rowCount === 0) {
        await client.query("ROLLBACK");

        return NextResponse.json(
          { error: "Company access denied" },
          { status: 403 }
        );
      }
    }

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
      [
        userId,
        body.type,
        body.type === "company" ? body.companyId : null,
      ]
    );

    await client.query("COMMIT");

    return NextResponse.json({
      success: true,
      activeAccount: {
        type: body.type,
        companyId:
          body.type === "company" ? body.companyId : null,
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
