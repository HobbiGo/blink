
import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

function textValue(
  value: unknown,
  max = 500
): string | null {
  if (typeof value !== "string") return null;

  const cleaned = value.trim();

  // Empty optional fields are valid and stored as NULL.
  if (!cleaned) return null;

  if (cleaned.length > max) return null;

  return cleaned;
}

function makeSlug(name: string) {
  const base =
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 150) || "company";

  return `${base}-${randomUUID().slice(0, 8)}`;
}

export async function GET() {
  try {
    const session = await auth();
    const userId = Number(session?.user?.id);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const result = await db.query(
      `SELECT
         c.*,
         cm.role,
         cm.membership_status,
         uas.active_company_id = c.id AS is_active
       FROM company_members cm
       JOIN companies c ON c.id = cm.company_id
       LEFT JOIN user_account_settings uas
         ON uas.user_id = cm.user_id
       WHERE cm.user_id = $1
         AND cm.membership_status = 'active'
         AND c.status = 'active'
       ORDER BY c.created_at DESC`,
      [userId]
    );

    return NextResponse.json({
      companies: result.rows,
    });
  } catch (error) {
    console.error("GET companies:", error);

    return NextResponse.json(
      { error: "Unable to retrieve companies" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await auth();
  const userId = Number(session?.user?.id);

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;

  try {
    const parsed = await request.json();

    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      throw new Error("Invalid body");
    }

    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 }
    );
  }

  const companyName = textValue(body.company_name, 200);

  if (!companyName) {
    return NextResponse.json(
      {
        error:
          "Company name is required (maximum 200 characters)",
      },
      { status: 400 }
    );
  }

  const fields = [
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
  ] as const;

  const data: Record<string, string | null> = {};

  for (const field of fields) {
    const rawValue = body[field];

    if (rawValue === undefined || rawValue === null) {
      data[field] = null;
      continue;
    }

    if (typeof rawValue !== "string") {
      return NextResponse.json(
        { error: `Invalid ${field}` },
        { status: 400 }
      );
    }

    const maxLength =
      field === "description" ? 5000 : 500;

    const value = textValue(rawValue, maxLength);

    // Empty optional values become NULL.
    // Non-empty values exceeding the limit are rejected.
    if (rawValue.trim().length > maxLength) {
      return NextResponse.json(
        { error: `Invalid or excessively long ${field}` },
        { status: 400 }
      );
    }

    data[field] = value;
  }

  let foundedYear: number | null = null;

  if (
    body.founded_year !== undefined &&
    body.founded_year !== null &&
    body.founded_year !== ""
  ) {
    foundedYear = Number(body.founded_year);

    if (
      !Number.isInteger(foundedYear) ||
      foundedYear < 1800 ||
      foundedYear > new Date().getFullYear()
    ) {
      return NextResponse.json(
        { error: "Invalid founded year" },
        { status: 400 }
      );
    }
  }

  if (
    data.email &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)
  ) {
    return NextResponse.json(
      { error: "Invalid company email" },
      { status: 400 }
    );
  }

  if (
    data.website &&
    !/^https?:\/\/[^\s]+$/i.test(data.website)
  ) {
    return NextResponse.json(
      {
        error: "Website must use a valid HTTP or HTTPS URL",
      },
      { status: 400 }
    );
  }

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const slug = makeSlug(companyName);

    const result = await client.query(
      `INSERT INTO companies (
        created_by,
        company_name,
        legal_name,
        slug,
        description,
        industry,
        company_size,
        founded_year,
        registration_number,
        email,
        phone,
        website,
        country,
        state,
        city,
        business_address,
        postal_code
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9,
        $10, $11, $12, $13, $14, $15, $16, $17
      )
      RETURNING *`,
      [
        userId,
        companyName,
        data.legal_name,
        slug,
        data.description,
        data.industry,
        data.company_size,
        foundedYear,
        data.registration_number,
        data.email,
        data.phone,
        data.website,
        data.country,
        data.state,
        data.city,
        data.business_address,
        data.postal_code,
      ]
    );

    const company = result.rows[0];

    await client.query(
      `INSERT INTO company_members (
        company_id,
        user_id,
        role,
        membership_status,
        joined_at
      )
      VALUES ($1, $2, 'owner', 'active', NOW())`,
      [company.id, userId]
    );

    await client.query(
      `INSERT INTO user_account_settings (
        user_id,
        active_account_type,
        active_company_id,
        updated_at
      )
      VALUES ($1, 'company', $2, NOW())
      ON CONFLICT (user_id)
      DO UPDATE SET
        active_account_type = 'company',
        active_company_id = EXCLUDED.active_company_id,
        updated_at = NOW()`,
      [userId, company.id]
    );

    await client.query("COMMIT");

    return NextResponse.json(
      {
        success: true,
        message: "Company created successfully",
        company,
        membership: {
          role: "owner",
          status: "active",
        },
      },
      { status: 201 }
    );
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("POST company:", error);

    return NextResponse.json(
      { error: "Unable to create company" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
