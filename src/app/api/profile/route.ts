
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

const PROFILE_FIELDS = [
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

const MAX_LENGTHS: Record<string, number> = {
  full_name: 150,
  username: 30,
  headline: 200,
  bio: 2000,
  phone: 30,
  country: 100,
  city: 100,
  website: 255,
  timezone: 100,
};

const PROFILE_SELECT = `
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
`;

async function getAuthenticatedUser() {
  const session = await auth();
  const userId = Number(session?.user?.id);

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return null;
  }

  return {
    userId,
    name:
      typeof session?.user?.name === "string"
        ? session.user.name.trim().slice(0, 150)
        : null,
  };
}

async function ensureProfile(
  userId: number,
  fullName: string | null
) {
  return db.query(
    `
      INSERT INTO personal_profiles (
        user_id,
        full_name
      )
      VALUES ($1, $2)
      ON CONFLICT (user_id)
      DO UPDATE SET
        user_id = EXCLUDED.user_id
      RETURNING ${PROFILE_SELECT}
    `,
    [userId, fullName]
  );
}

export async function GET() {
  try {
    const user = await getAuthenticatedUser();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const result = await ensureProfile(
      user.userId,
      user.name
    );

    return NextResponse.json({
      success: true,
      profile: result.rows[0],
    });
  } catch (error) {
    console.error("Get profile error:", error);

    return NextResponse.json(
      { success: false, error: "Unable to retrieve profile" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getAuthenticatedUser();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid JSON body" },
        { status: 400 }
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { success: false, error: "Request body must be an object" },
        { status: 400 }
      );
    }

    const entries = Object.entries(
      body as Record<string, unknown>
    );

    if (entries.length === 0) {
      return NextResponse.json(
        { success: false, error: "No profile fields provided" },
        { status: 400 }
      );
    }

    const updates: Record<string, string | null> = {};

    for (const [key, value] of entries) {
      if (
        !PROFILE_FIELDS.includes(
          key as (typeof PROFILE_FIELDS)[number]
        )
      ) {
        return NextResponse.json(
          { success: false, error: `Field not allowed: ${key}` },
          { status: 400 }
        );
      }

      if (value !== null && typeof value !== "string") {
        return NextResponse.json(
          { success: false, error: `Invalid value for ${key}` },
          { status: 400 }
        );
      }

      let normalized =
        typeof value === "string"
          ? value.trim() || null
          : null;

      // Normalize usernames to lowercase.
      if (key === "username" && normalized !== null) {
        normalized = normalized.toLowerCase();
      }

      if (
        normalized !== null &&
        MAX_LENGTHS[key] !== undefined &&
        normalized.length > MAX_LENGTHS[key]
      ) {
        return NextResponse.json(
          {
            success: false,
            error: `${key} exceeds ${MAX_LENGTHS[key]} characters`,
          },
          { status: 400 }
        );
      }

      updates[key] = normalized;
    }

    if (
      updates.full_name !== undefined &&
      updates.full_name === null
    ) {
      return NextResponse.json(
        { success: false, error: "Full name cannot be empty" },
        { status: 400 }
      );
    }

    if (
      updates.username !== undefined &&
      updates.username !== null &&
      !/^[a-z0-9_]{3,30}$/.test(updates.username)
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Username must be 3–30 letters, numbers, or underscores",
        },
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
        { success: false, error: "Invalid profile visibility" },
        { status: 400 }
      );
    }

    for (const key of ["avatar_url", "website"]) {
      const value = updates[key];

      if (value !== undefined && value !== null) {
        try {
          const url = new URL(value);

          if (!["https:", "http:"].includes(url.protocol)) {
            throw new Error("Invalid protocol");
          }
        } catch {
          return NextResponse.json(
            { success: false, error: `Invalid ${key}` },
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
      `
        UPDATE personal_profiles
        SET ${setClause},
            updated_at = NOW()
        WHERE user_id = $1
        RETURNING ${PROFILE_SELECT}
      `,
      [user.userId, ...values]
    );

    if (!result.rows[0]) {
      return NextResponse.json(
        { success: false, error: "Profile not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      profile: result.rows[0],
      message: "Personal profile updated successfully.",
    });
  } catch (error: unknown) {
    const dbError = error as {
      code?: string;
      constraint?: string;
    };

    if (
      dbError.code === "23505" &&
      (
        dbError.constraint === "personal_profiles_username_key" ||
        dbError.constraint === "personal_profiles_username_lower_unique"
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Username is already taken.",
        },
        { status: 409 }
      );
    }

    console.error("Update profile error:", error);

    return NextResponse.json(
      { success: false, error: "Unable to update profile" },
      { status: 500 }
    );
  }
}
