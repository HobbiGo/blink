import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  const userId = Number(session?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const result = await db.query(
      `SELECT id, public_url, original_filename, mime_type, size_bytes, created_at
       FROM media_assets
       WHERE user_id=$1 AND category='feed' AND media_type='audio'
       ORDER BY created_at DESC
       LIMIT 100`,
      [userId],
    );
    return NextResponse.json({ success: true, tracks: result.rows });
  } catch (error) {
    console.error("GET creator audio library:", error);
    return NextResponse.json({ error: "Audio library is not available." }, { status: 503 });
  }
}
