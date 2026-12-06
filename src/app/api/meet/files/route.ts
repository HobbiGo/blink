import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function currentUserId() {
  const session = await auth();
  const id = Number(session?.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
function validId(value: unknown) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
async function activeParticipant(meetingId: string, userId: number) {
  // A request made from inside the room is itself a heartbeat. Refresh it here
  // so the files panel does not race the first meeting poll or fail after tab sleep.
  const result = await db.query(
    `UPDATE blink_meet_participants p
     SET last_seen_at = NOW()
     FROM blink_meetings m
     WHERE p.meeting_id = $1
       AND p.user_id = $2
       AND p.left_at IS NULL
       AND m.id = p.meeting_id
       AND m.status = 'active'
     RETURNING p.is_host`,
    [meetingId, userId],
  );
  return result.rows[0] || null;
}

export async function GET(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const meetingId = request.nextUrl.searchParams.get("meetingId") || "";
  if (!validId(meetingId)) return NextResponse.json({ error: "Invalid meeting ID." }, { status: 400 });
  if (!(await activeParticipant(meetingId, userId))) return NextResponse.json({ error: "Active meeting participant required." }, { status: 403 });
  try {
    const [files, presentation, available] = await Promise.all([
      db.query(
        `SELECT mf.media_id, ma.original_filename, ma.mime_type, ma.media_type, ma.size_bytes,
                p.display_name AS added_by_name, mf.created_at AS added_at
         FROM blink_meet_files mf
         JOIN media_assets ma ON ma.id=mf.media_id
         JOIN blink_meet_participants p ON p.meeting_id=mf.meeting_id AND p.user_id=mf.added_by
         WHERE mf.meeting_id=$1 ORDER BY mf.created_at DESC`,
        [meetingId],
      ),
      db.query(
        `SELECT presentation_media_id AS media_id, presentation_page
         FROM blink_meetings WHERE id=$1 AND status='active'`,
        [meetingId],
      ),
      db.query(
        `SELECT DISTINCT ma.id AS media_id, ma.original_filename, ma.mime_type, ma.media_type, ma.size_bytes
         FROM media_assets ma
         WHERE ma.media_type IN ('image','video')
           AND (
             (ma.user_id=$1 AND ma.category IN ('feed','product'))
             OR (ma.category='feed' AND EXISTS (
               SELECT 1 FROM feed_post_media fpm JOIN feed_posts fp ON fp.id=fpm.post_id
               JOIN feed_post_destinations fd ON fd.post_id=fp.id
               WHERE fpm.media_id=ma.id AND fp.status='published'
                 AND fp.moderation_status='approved' AND fd.destination_type='public'
             ))
             OR (ma.category='product' AND EXISTS (
               SELECT 1 FROM blink_product_media bpm JOIN blink_products bp ON bp.id=bpm.product_id
               WHERE bpm.media_id=ma.id AND bp.status='published'
                 AND (bp.listing_expires_at IS NULL OR bp.listing_expires_at>NOW())
             ))
           )
         ORDER BY ma.original_filename LIMIT 100`,
        [userId],
      ),
    ]);
    return NextResponse.json({
      files: files.rows,
      presentation: presentation.rows[0] || null,
      available: available.rows,
    });
  } catch (error) {
    console.error("GET /api/meet/files:", error);
    return NextResponse.json({ error: "Unable to load meeting files." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  const meetingId = typeof body.meetingId === "string" ? body.meetingId : "";
  if (!validId(meetingId)) return NextResponse.json({ error: "Invalid meeting ID." }, { status: 400 });
  const participant = await activeParticipant(meetingId, userId);
  if (!participant) return NextResponse.json({ error: "Active meeting participant required." }, { status: 403 });
  const action = typeof body.action === "string" ? body.action : "";

  try {
    if (action === "attach") {
      const mediaId = typeof body.mediaId === "string" ? body.mediaId : "";
      if (!validId(mediaId)) return NextResponse.json({ error: "Invalid media ID." }, { status: 400 });
      const accessible = await db.query(
        `SELECT ma.id FROM media_assets ma
         WHERE ma.id=$1 AND (
           ma.user_id=$2 OR
           (ma.category='feed' AND EXISTS (
             SELECT 1 FROM feed_post_media fpm JOIN feed_posts fp ON fp.id=fpm.post_id
             JOIN feed_post_destinations d ON d.post_id=fp.id
             WHERE fpm.media_id=ma.id AND fp.status='published' AND fp.moderation_status='approved'
               AND d.destination_type='public'
           )) OR
           (ma.category='product' AND EXISTS (
             SELECT 1 FROM blink_product_media bpm JOIN blink_products bp ON bp.id=bpm.product_id
             WHERE bpm.media_id=ma.id AND bp.status='published'
               AND (bp.listing_expires_at IS NULL OR bp.listing_expires_at>NOW())
           ))
         )`,
        [mediaId, userId],
      );
      if (!accessible.rows[0]) return NextResponse.json({ error: "This file is not available to your account." }, { status: 404 });
      const kind = await db.query(
        "SELECT media_type FROM media_assets WHERE id=$1",
        [mediaId],
      );
      if (!["image", "video", "document"].includes(kind.rows[0]?.media_type)) return NextResponse.json({ error: "Unsupported file type." }, { status: 415 });
      await db.query(
        `INSERT INTO blink_meet_files (meeting_id, media_id, added_by)
         VALUES ($1,$2,$3) ON CONFLICT (meeting_id,media_id) DO NOTHING`,
        [meetingId, mediaId, userId],
      );
      return NextResponse.json({ success: true }, { status: 201 });
    }

    if (action === "present") {
      if (!participant.is_host) return NextResponse.json({ error: "Only the host can control the presentation." }, { status: 403 });
      const mediaId = body.mediaId === null ? null : typeof body.mediaId === "string" ? body.mediaId : "";
      if (mediaId !== null && !validId(mediaId)) return NextResponse.json({ error: "Invalid media ID." }, { status: 400 });
      if (mediaId) {
        const linked = await db.query(
          "SELECT 1 FROM blink_meet_files WHERE meeting_id=$1 AND media_id=$2",
          [meetingId, mediaId],
        );
        if (!linked.rows[0]) return NextResponse.json({ error: "Attach the file before presenting it." }, { status: 404 });
      }
      await db.query(
        `UPDATE blink_meetings SET presentation_media_id=$2, presentation_page=1
         WHERE id=$1 AND status='active'`,
        [meetingId, mediaId],
      );
      return NextResponse.json({ success: true, mediaId, page: 1 });
    }

    if (action === "page") {
      if (!participant.is_host) return NextResponse.json({ error: "Only the host can change presentation pages." }, { status: 403 });
      const page = Number(body.page);
      if (!Number.isSafeInteger(page) || page < 1 || page > 500) {
        return NextResponse.json({ error: "Presentation page must be between 1 and 500." }, { status: 400 });
      }
      const updated = await db.query(
        `UPDATE blink_meetings SET presentation_page=$2
         WHERE id=$1 AND status='active' AND presentation_media_id IS NOT NULL
         RETURNING presentation_page`,
        [meetingId, page],
      );
      if (!updated.rows[0]) return NextResponse.json({ error: "No active presentation to control." }, { status: 409 });
      return NextResponse.json({ success: true, page: Number(updated.rows[0].presentation_page) });
    }
    return NextResponse.json({ error: "Unknown Meet files action." }, { status: 400 });
  } catch (error) {
    console.error("POST /api/meet/files:", error);
    return NextResponse.json({ error: "Unable to update meeting files." }, { status: 500 });
  }
}
