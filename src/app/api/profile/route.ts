
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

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
         user_id,
         full_name,
         username,
         avatar_url,
         headline,
         bio,
         phone,
         country,
         city,
         website,
         timezone,
         visibility,
         created_at,
         updated_at
       FROM personal_profiles
       WHERE user_id = $1
       LIMIT 1`,
      [userId]
    );

    if (!result.rows[0]) {
      return NextResponse.json(
        { error: "Profile not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      profile: result.rows[0],
    });
  } catch (error) {
    console.error("Get profile error:", error);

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

    let body: Record<string, unknown>;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400 }
      );
    }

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
    ];

    const entries = Object.entries(body);

    if (
      entries.length === 0 ||
      entries.some(([key]) => !allowedFields.includes(key))
    ) {
      return NextResponse.json(
        { error: "Invalid or empty profile fields" },
        { status: 400 }
      );
    }

    const updates: Record<string, string | null> = {};

    for (const [key, value] of entries) {
      if (value !== null && typeof value !== "string") {
        return NextResponse.json(
          { error: `Invalid value for ${key}` },
          { status: 400 }
        );
      }

      updates[key] =
        typeof value === "string" ? value.trim() || null : null;
    }

    if (
      updates.full_name !== undefined &&
      (!updates.full_name || updates.full_name.length > 120)
    ) {
      return NextResponse.json(
        { error: "Full name must be 1–120 characters" },
        { status: 400 }
      );
    }

    if (
      updates.username !== undefined &&
      updates.username !== null &&
      !/^[a-zA-Z0-9_]{3,30}$/.test(updates.username)
    ) {
      return NextResponse.json(
        { error: "Username must be 3–30 letters, numbers, or underscores" },
        { status: 400 }
      );
    }

    if (
      updates.visibility !== undefined &&
      !["public", "private", "connections"].includes(
        updates.visibility ?? ""
      )
    ) {
      return NextResponse.json(
        { error: "Invalid profile visibility" },
        { status: 400 }
      );
    }

    for (const key of [
      "headline",
      "bio",
      "phone",
      "country",
      "city",
      "timezone",
    ]) {
      if (updates[key] && updates[key]!.length > 500) {
        return NextResponse.json(
          { error: `${key} is too long` },
          { status: 400 }
        );
      }
    }

    for (const key of ["avatar_url", "website"]) {
      const value = updates[key];

      if (value) {
        try {
          const url = new URL(value);

          if (!["https:", "http:"].includes(url.protocol)) {
            throw new Error("Invalid protocol");
          }
        } catch {
          return NextResponse.json(
            { error: `Invalid ${key}` },
            { status: 400 }
          );
        }
      }
    }

    const fields = Object.keys(updates);
    const values = Object.values(updates);

    const setClause = fields
      .map((field, index) => `${field} = $${index + 2}`)
      .join(", ");

    const result = await db.query(
      `UPDATE personal_profiles
       SET ${setClause}, updated_at = NOW()
       WHERE user_id = $1
       RETURNING
         user_id,
         full_name,
         username,
         avatar_url,
         headline,
         bio,
         phone,
         country,
         city,
         website,
         timezone,
         visibility,
         created_at,
         updated_at`,
      [userId, ...values]
    );

    if (!result.rows[0]) {
      return NextResponse.json(
        { error: "Profile not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      profile: result.rows[0],
    });
  } catch (error) {
    console.error("Update profile error:", error);

    return NextResponse.json(
      { error: "Unable to update profile" },
      { status: 500 }
    );
  }
}
