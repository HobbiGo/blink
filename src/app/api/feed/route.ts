import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type FeedDestination = "public" | "company";

async function getAuthenticatedUser() {
  const session = await auth();
  const userId = Number(session?.user?.id);

  if (!Number.isInteger(userId) || userId <= 0) {
    return null;
  }

  return userId;
}

// GET /api/feed?tab=for-you|company
export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUser();

    if (!userId) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const tab = request.nextUrl.searchParams.get("tab") || "for-you";
    const companyOnly = tab === "company";

    const result = await db.query(
      `
      SELECT
        p.id,
        p.author_id,
        p.publisher_type,
        p.company_id,
        p.title,
        p.content,
        p.post_type,
        p.status,
        p.published_at,
        p.created_at,
        u.name AS author_name,
        publisher.company_name AS publisher_company_name,
        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'type', d.destination_type,
                'company_id', d.company_id,
                'company_name', destination_company.company_name
              )
              ORDER BY d.destination_type
            )
            FROM feed_post_destinations d
            LEFT JOIN companies destination_company
              ON destination_company.id = d.company_id
            WHERE d.post_id = p.id
          ),
          '[]'::json
        ) AS destinations
      FROM feed_posts p
      LEFT JOIN users u
        ON u.id = p.author_id
      LEFT JOIN companies publisher
        ON publisher.id = p.company_id
      WHERE
        p.status = 'published'
        AND p.moderation_status = 'approved'
        AND EXISTS (
          SELECT 1
          FROM feed_post_destinations d
          WHERE d.post_id = p.id
            AND (
              ($2::boolean = FALSE AND d.destination_type = 'public')
              OR (
                d.destination_type = 'company'
                AND EXISTS (
                  SELECT 1
                  FROM company_members cm
                  JOIN companies c
                    ON c.id = cm.company_id
                  WHERE cm.company_id = d.company_id
                    AND cm.user_id = $1
                    AND cm.membership_status = 'active'
                    AND c.status = 'active'
                )
              )
            )
        )
      ORDER BY
        p.published_at DESC NULLS LAST,
        p.created_at DESC
      LIMIT 30
      `,
      [userId, companyOnly]
    );

    return NextResponse.json({
      success: true,
      posts: result.rows,
    });
  } catch (error) {
    console.error("GET /api/feed error:", error);

    return NextResponse.json(
      { error: "Unable to load feed." },
      { status: 500 }
    );
  }
}
