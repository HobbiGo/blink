import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest, context: { params: Promise<{ projectId: string }> }) {
  const session = await auth();
  const userId = Number(session?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { projectId } = await context.params;
  if (!UUID.test(projectId)) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  const body = await request.json().catch(() => null);
  const mediaId = body && typeof body === "object" ? (body as Record<string, unknown>).mediaId : null;
  if (typeof mediaId !== "string" || !UUID.test(mediaId)) return NextResponse.json({ error: "Invalid video reference." }, { status: 400 });

  try {
    const owned = await db.query(
      `SELECT ma.id, ma.has_audio
       FROM creator_projects cp
       JOIN creator_project_media cpm ON cpm.project_id=cp.id
       JOIN media_assets ma ON ma.id=cpm.media_id
       WHERE cp.id=$1 AND cp.owner_id=$2 AND ma.id=$3
         AND ma.user_id=$2 AND ma.category='feed' AND ma.media_type='video'
         AND cpm.role='source'
       LIMIT 1`,
      [projectId, userId, mediaId],
    );
    if (!owned.rows[0]) return NextResponse.json({ error: "Video tidak ditemukan pada project ini." }, { status: 404 });
    if (owned.rows[0].has_audio === false) return NextResponse.json({ error: "Auto Cut memerlukan video yang memiliki track audio." }, { status: 422 });

    const ready = await db.query(
      "SELECT id FROM media_asset_variants WHERE media_id=$1 AND variant_key='auto-cut-mp4' AND status='ready' LIMIT 1",
      [mediaId],
    );
    if (ready.rows[0]) return NextResponse.json({ success: true, status: "ready", message: "Versi Auto Cut sudah tersedia." });

    await db.query(
      `INSERT INTO media_processing_jobs (media_id,job_type)
       VALUES ($1,'auto-cut')
       ON CONFLICT (media_id,job_type)
       DO UPDATE SET status='queued',attempts=0,available_at=now(),locked_at=NULL,last_error=NULL,updated_at=now()
       WHERE media_processing_jobs.status='failed'`,
      [mediaId],
    );
    return NextResponse.json({ success: true, status: "queued", message: "Auto Cut masuk antrean Media Engine." }, { status: 202 });
  } catch (error) {
    console.error("POST creator Auto Cut:", error);
    return NextResponse.json({ error: "Auto Cut belum dapat dimasukkan ke antrean." }, { status: 503 });
  }
}
