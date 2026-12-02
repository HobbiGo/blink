
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

type Context = {
  params: Promise<{ id: string }>;
};

const editableFields = [
  "company_name",
  "legal_name",
  "description",
  "industry",
  "company_size",
  "registration_number",
  "email",
  "phone",
  "website",
  "country",
  "state",
  "city",
  "business_address",
  "postal_code",
  "logo_url",
  "cover_image_url",
] as const;

async function getAuthorizedCompany(
  companyId: string,
  userId: number
) {
  return db.query(
    `SELECT c.*, cm.role
     FROM companies c
     JOIN company_members cm
       ON cm.company_id = c.id
     WHERE c.id = $1
       AND cm.user_id = $2
       AND cm.membership_status = 'active'
     LIMIT 1`,
    [companyId, userId]
  );
}

export async function GET(
  _request: Request,
  context: Context
) {
  try {
    const session = await auth();
    const userId = Number(session?.user?.id);
    const { id } = await context.params;

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return NextResponse.json(
        { error: "Invalid company ID" },
        { status: 400 }
      );
    }

    const result = await getAuthorizedCompany(id, userId);

    if (!result.rows[0]) {
      return NextResponse.json(
        { error: "Company not found or access denied" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      company: result.rows[0],
    });
  } catch (error) {
    console.error("GET company:", error);

    return NextResponse.json(
      { error: "Unable to retrieve company" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: Context
) {
  try {
    const session = await auth();
    const userId = Number(session?.user?.id);
    const { id } = await context.params;

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return NextResponse.json(
        { error: "Invalid company ID" },
        { status: 400 }
      );
    }

    const body = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 }
      );
    }

    const fields = editableFields.filter(
      (field) => Object.prototype.hasOwnProperty.call(body, field)
    );

    if (fields.length === 0) {
      return NextResponse.json(
        { error: "No valid company fields provided" },
        { status: 400 }
      );
    }

    for (const field of fields) {
      const value = body[field];

      if (value !== null && typeof value !== "string") {
        return NextResponse.json(
          { error: `Invalid value for ${field}` },
          { status: 400 }
        );
      }

      const max = field === "description" ? 5000 : 500;

      if (typeof value === "string" && value.length > max) {
        return NextResponse.json(
          { error: `${field} is too long` },
          { status: 400 }
        );
      }
    }

    if (
      fields.includes("company_name") &&
      !String(body.company_name ?? "").trim()
    ) {
      return NextResponse.json(
        { error: "Company name cannot be empty" },
        { status: 400 }
      );
    }

    if (
      body.email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)
    ) {
      return NextResponse.json(
        { error: "Invalid company email" },
        { status: 400 }
      );
    }

    for (const field of ["website", "logo_url", "cover_image_url"] as const) {
      if (body[field]) {
        try {
          const url = new URL(body[field]);

          if (!["http:", "https:"].includes(url.protocol)) {
            throw new Error("Invalid protocol");
          }
        } catch {
          return NextResponse.json(
            { error: `Invalid ${field}` },
            { status: 400 }
          );
        }
      }
    }

    const client = await db.connect();

    try {
      await client.query("BEGIN");

      const membership = await client.query(
        `SELECT role
         FROM company_members
         WHERE company_id = $1
           AND user_id = $2
           AND membership_status = 'active'
         FOR UPDATE`,
        [id, userId]
      );

      const role = membership.rows[0]?.role;

      if (!["owner", "admin"].includes(role)) {
        await client.query("ROLLBACK");

        return NextResponse.json(
          { error: "Insufficient company permissions" },
          { status: 403 }
        );
      }

      const values: unknown[] = [id];
      const assignments = fields.map((field, index) => {
        values.push(
          typeof body[field] === "string"
            ? body[field].trim()
            : body[field]
        );

        return `${field} = $${index + 2}`;
      });

      assignments.push("updated_at = NOW()");

      const result = await client.query(
        `UPDATE companies
         SET ${assignments.join(", ")}
         WHERE id = $1
         RETURNING *`,
        values
      );

      await client.query("COMMIT");

      return NextResponse.json({
        success: true,
        company: result.rows[0],
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("PATCH company:", error);

    return NextResponse.json(
      { error: "Unable to update company" },
      { status: 500 }
    );
  }
}
