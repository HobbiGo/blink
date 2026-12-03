
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const allowedFields = [
  "company_name",
  "logo_url",
  "legal_name",
  "description",
  "industry",
  "company_size",
  "founded_year",
  "registration_number",
  "email",
  "phone",
  "website",
  "country",
  "state",
  "city",
  "business_address",
  "postal_code",
] as const;

type Field = (typeof allowedFields)[number];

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

async function getCompanyId(context: Context) {
  const { id } = await context.params;

  return UUID_REGEX.test(id) ? id : null;
}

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

    const id = await getCompanyId(context);

    if (!id) {
      return NextResponse.json(
        { error: "Invalid company ID" },
        { status: 400 }
      );
    }

    const result = await db.query(
      `SELECT
         c.*,
         cm.role,
         cm.membership_status
       FROM companies c
       JOIN company_members cm
         ON cm.company_id = c.id
       JOIN user_account_settings uas
         ON uas.user_id = cm.user_id
       WHERE c.id = $1
         AND cm.user_id = $2
         AND cm.membership_status = 'active'
         AND c.status = 'active'
         AND uas.active_account_type = 'company'
         AND uas.active_company_id = c.id
       LIMIT 1`,
      [id, userId]
    );

    if (!result.rows[0]) {
      return NextResponse.json(
        { error: "Company not found or access denied" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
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
    const userId = await getUserId();

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const id = await getCompanyId(context);

    if (!id) {
      return NextResponse.json(
        { error: "Invalid company ID" },
        { status: 400 }
      );
    }

    let body: Record<string, unknown>;

    try {
      body = await request.json();

      if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body)
      ) {
        throw new Error("Invalid body");
      }
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400 }
      );
    }

    const entries = Object.entries(body);

    if (
      entries.length === 0 ||
      entries.some(
        ([key]) => !allowedFields.includes(key as Field)
      )
    ) {
      return NextResponse.json(
        { error: "Invalid or empty company fields" },
        { status: 400 }
      );
    }

    const updates: Record<
      string,
      string | number | null
    > = {};

    for (const [key, value] of entries) {
      if (key === "founded_year") {
        if (value === null || value === "") {
          updates[key] = null;
          continue;
        }

        const year = Number(value);

        if (
          !Number.isInteger(year) ||
          year < 1800 ||
          year > new Date().getFullYear()
        ) {
          return NextResponse.json(
            { error: "Invalid founded year" },
            { status: 400 }
          );
        }

        updates[key] = year;
        continue;
      }

      if (value !== null && typeof value !== "string") {
        return NextResponse.json(
          { error: `Invalid value for ${key}` },
          { status: 400 }
        );
      }

      const cleaned =
        typeof value === "string"
          ? value.trim()
          : null;

      const maxLength =
        key === "description" ? 5000 : 500;

      if (
        cleaned !== null &&
        cleaned.length > maxLength
      ) {
        return NextResponse.json(
          { error: `${key} is too long` },
          { status: 400 }
        );
      }

      updates[key] = cleaned || null;
    }

    if (
      updates.company_name !== undefined &&
      (
        typeof updates.company_name !== "string" ||
        updates.company_name.length < 1 ||
        updates.company_name.length > 200
      )
    ) {
      return NextResponse.json(
        { error: "Company name must be 1–200 characters" },
        { status: 400 }
      );
    }

    if (
      typeof updates.email === "string" &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        updates.email
      )
    ) {
      return NextResponse.json(
        { error: "Invalid company email" },
        { status: 400 }
      );
    }

    if (typeof updates.website === "string") {
      try {
        const url = new URL(updates.website);

        if (
          !["http:", "https:"].includes(url.protocol)
        ) {
          throw new Error("Invalid protocol");
        }
      } catch {
        return NextResponse.json(
          { error: "Invalid website URL" },
          { status: 400 }
        );
      }
    }

    if (typeof updates.logo_url === "string") {
      const mediaResult = await db.query(
        `SELECT id
         FROM media_assets
         WHERE user_id = $1
           AND category = 'company'
           AND public_url = $2
         LIMIT 1`,
        [userId, updates.logo_url]
      );

      if (!mediaResult.rows[0]) {
        return NextResponse.json(
          { error: "Company logo must be uploaded to BLINK media storage first." },
          { status: 400 }
        );
      }
    }

    const fields = Object.keys(updates);
    const values = Object.values(updates);

    const setClause = fields
      .map(
        (field, index) =>
          `${field} = $${index + 2}`
      )
      .join(", ");

    const result = await db.query(
      `UPDATE companies AS c
       SET ${setClause},
           updated_at = NOW()
       WHERE c.id = $1
         AND c.status = 'active'
         AND EXISTS (
           SELECT 1
           FROM company_members AS cm
           JOIN user_account_settings AS uas
             ON uas.user_id = cm.user_id
           WHERE cm.company_id = c.id
             AND cm.user_id = $${values.length + 2}
             AND cm.membership_status = 'active'
             AND cm.role IN ('owner', 'admin')
             AND uas.active_account_type = 'company'
             AND uas.active_company_id = c.id
         )
       RETURNING c.*`,
      [id, ...values, userId]
    );

    if (!result.rows[0]) {
      return NextResponse.json(
        {
          error:
            "Company not found or permission denied",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Company updated successfully",
      company: result.rows[0],
    });
  } catch (error) {
    console.error("PATCH company:", error);

    return NextResponse.json(
      { error: "Unable to update company" },
      { status: 500 }
    );
  }
}
