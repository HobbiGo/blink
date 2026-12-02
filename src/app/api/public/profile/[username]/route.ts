
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    username: string;
  }>;
};

export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { username: rawUsername } = await context.params;
    const username = rawUsername.trim().toLowerCase();

    // Validate username format
    if (!/^[a-z0-9_]{3,30}$/.test(username)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid username.",
        },
        { status: 400 }
      );
    }

    // Retrieve only public profile information
    const result = await db.query(
      `
        SELECT
          user_id,
          full_name,
          username,
          avatar_url,
          headline,
          bio,
          country,
          city,
          website,
          visibility,
          created_at
        FROM personal_profiles
        WHERE LOWER(username) = $1
        LIMIT 1
      `,
      [username]
    );

    const profile = result.rows[0];

    if (!profile) {
      return NextResponse.json(
        {
          success: false,
          error: "Profile not found.",
        },
        { status: 404 }
      );
    }

    // Private profiles must not be exposed publicly
    if (profile.visibility === "private") {
      return NextResponse.json(
        {
          success: false,
          error: "This profile is private.",
        },
        { status: 403 }
      );
    }

    // Connections-only profiles are not public yet.
    // A connection authorization system must be implemented
    // before these profiles can be exposed to connections.
    if (profile.visibility === "connections") {
      return NextResponse.json(
        {
          success: false,
          error: "This profile is only visible to connections.",
        },
        { status: 403 }
      );
    }

    // Return only approved public fields
    return NextResponse.json({
      success: true,
      profile: {
        full_name: profile.full_name,
        username: profile.username,
        avatar_url: profile.avatar_url,
        headline: profile.headline,
        bio: profile.bio,
        country: profile.country,
        city: profile.city,
        website: profile.website,
        visibility: profile.visibility,
        created_at: profile.created_at,
      },
    });
  } catch (error) {
    console.error("Public profile API error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to retrieve public profile.",
      },
      { status: 500 }
    );
  }
}
