
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    // Verify authenticated user
    const session = await auth();
    const userId = Number(session?.user?.id);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    // Read username from query parameter
    const rawUsername =
      request.nextUrl.searchParams.get("username") ?? "";

    const username = rawUsername.trim().toLowerCase();

    // Validate username
    if (!/^[a-z0-9_]{3,30}$/.test(username)) {
      return NextResponse.json(
        {
          success: false,
          available: false,
          error:
            "Username must contain 3–30 letters, numbers, or underscores.",
        },
        { status: 400 }
      );
    }

    // Check whether another account already uses this username
    const result = await db.query(
      `
        SELECT EXISTS (
          SELECT 1
          FROM personal_profiles
          WHERE LOWER(username) = $1
            AND user_id <> $2
        ) AS taken
      `,
      [username, userId]
    );

    const available = !result.rows[0].taken;

    return NextResponse.json({
      success: true,
      username,
      available,
      message: available
        ? "Username is available."
        : "Username is already taken.",
    });
  } catch (error) {
    console.error("Username availability error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to check username availability.",
      },
      { status: 500 }
    );
  }
}
