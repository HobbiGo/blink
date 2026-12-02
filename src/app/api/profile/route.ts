
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

const allowedFields = [
  "full_name",
  "username",
  "avatar_url",
  "headline",
  "bio",
  "phone",
  "country",
  "city",
  "website",
  "timezone",
  "visibility",
] as const;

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
         u.id,
         u.name,
         u.email,
         u.image,
         p.username,
         p.avatar_url,
         p.headline,
         p.bio,
         p.phone,
         p.country,
         p.city,
         p.website,
         p.timezone,
         p.visibility,
         p.created_at,
         p.updated_at
       FROM users u
       LEFT JOIN personal_profiles p
         ON p.user_id = u.id
       WHERE u.id = $1
       LIMIT 1`,
      [userId]
    );

    if (!result.rows[0]) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      profile: result.rows[0],
    });
  } catch (error) {
    console.error("GET profile:", error);

    return NextResponse.json(
      { error: "Unable to retrieve profile" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await auth();
    const userId = Number(session?.user?.id);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 }
      );
    }

    const fields = allowedFields.filter(
      (field) => Object.prototype.hasOwnProperty.call(body, field)
    );

    if (fields.length === 0) {
      return NextResponse.json(
        { error: "No valid profile fields provided" },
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

      if (typeof value === "string" && value.length > 5000) {
        return NextResponse.json(
          { error: `Value too long for ${field}` },
          { status: 400 }
        );
      }
    }

    if (
      body.visibility !== undefined &&
      !["public", "private", "connections"].includes(body.visibility)
    ) {
      return NextResponse.json(
        { error: "Invalid profile visibility" },
        { status: 400 }
      );
    }

    if (
      body.username !== undefined &&
      body.username !== null &&
      !/^[a-zA-Z0-9_]{3,50}$/.test(body.username)
    ) {
      return NextResponse.json(
        { error: "Username must contain 3–50 letters, numbers or underscores" },
        { status: 400 }
      );
    }

    const client = await db.connect();

    try {
      await client.query("BEGIN");

      const values: unknown[] = [userId];
      const columns = ["user_id"];
      const placeholders = ["$1"];

      fields.forEach((field, index) => {
        values.push(body[field]);
        columns.push(field);
        placeholders.push(`$${index + 2}`);
      });

      const updates = fields.map(
        (field) => `${field} = EXCLUDED.${field}`
      );

      updates.push("updated_at = NOW()");

      await client.query(
        `INSERT INTO personal_profiles (${columns.join(", ")})
         VALUES (${placeholders.join(", ")})
         ON CONFLICT (user_id)
         DO UPDATE SET ${updates.join(", ")}`,
        values
      );

      if (fields.includes("full_name")) {
        await client.query(
          `UPDATE users SET name = $1 WHERE id = $2`,
          [body.full_name, userId]
        );
      }

      await client.query("COMMIT");

      return NextResponse.json({
        success: true,
        message: "Personal profile updated",
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    const code = (error as { code?: string })?.code;

    if (code === "23505") {
      return NextResponse.json(
        { error: "Username is already taken" },
        { status: 409 }
      );
    }

    console.error("PATCH profile:", error);

    return NextResponse.json(
      { error: "Unable to update profile" },
      { status: 500 }
    );
  }
}
