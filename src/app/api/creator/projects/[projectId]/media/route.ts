import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ projectId: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ROLES = new Set(["source", "cover", "audio", "attachment", "thumbnail"]);

async function getUserId() {
  const session = await auth();
  const id = Number(session?.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

async function ownedProject(projectId: string, userId: number) {
  const result = await db.query(
    "SELECT id FROM creator_projects WHERE id=$1 AND owner_id=$2 LIMIT 1",
    [projectId, userId],
  );
  return Boolean(result.rows[0]);
}

async function listMedia(projectId: string) {
  const result = await db.query(
    `SELECT ma.id, ma.public_url, ma.original_filename, ma.media_type, ma.mime_type,
            ma.size_bytes, cpm.role, cpm.position, cpm.created_at
     FROM creator_project_media cpm
     JOIN media_assets ma ON ma.id=cpm.media_id
     WHERE cpm.project_id=$1
     ORDER BY cpm.position ASC, cpm.created_at ASC`,
    [projectId],
  );
  return result.rows;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { projectId } = await context.params;
  if (!UUID.test(projectId) || !(await ownedProject(projectId, userId))) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }
  try {
    return NextResponse.json({ success: true, media: await listMedia(projectId) });
  } catch (error) {
    console.error("GET creator project media:", error);
    return NextResponse.json({ error: "Project media is not available." }, { status: 503 });
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { projectId } = await context.params;
  if (!UUID.test(projectId) || !(await ownedProject(projectId, userId))) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid media attachment." }, { status: 400 });
  }
  const payload = body as Record<string, unknown>;
  const mediaIds = Array.isArray(payload.mediaIds) ? payload.mediaIds : [payload.mediaId];
  const role = typeof payload.role === "string" ? payload.role : "attachment";
  if (!ROLES.has(role) || mediaIds.length < 1 || mediaIds.length > 30 ||
      mediaIds.some(id => typeof id !== "string" || !UUID.test(id)) ||
      new Set(mediaIds).size !== mediaIds.length) {
    return NextResponse.json({ error: "Invalid media list or role." }, { status: 400 });
  }

  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const owned = await client.query(
      "SELECT id FROM media_assets WHERE user_id=$1 AND id=ANY($2::uuid[])",
      [userId, mediaIds],
    );
    if (owned.rows.length !== mediaIds.length) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "One or more media files are not owned by this account." }, { status: 403 });
    }
    for (let index = 0; index < mediaIds.length; index += 1) {
      await client.query(
        `INSERT INTO creator_project_media (project_id,media_id,role,position)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (project_id,media_id,role)
         DO UPDATE SET position=EXCLUDED.position`,
        [projectId, mediaIds[index], role, index],
      );
    }
    await client.query("COMMIT");
    return NextResponse.json({ success: true, media: await listMedia(projectId) }, { status: 201 });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("POST creator project media:", error);
    return NextResponse.json({ error: "Unable to attach media to this project." }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { projectId } = await context.params;
  if (!UUID.test(projectId) || !(await ownedProject(projectId, userId))) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid media reference." }, { status: 400 });
  const payload = body as Record<string, unknown>;
  const mediaId = payload.mediaId;
  const role = typeof payload.role === "string" ? payload.role : "attachment";
  if (typeof mediaId !== "string" || !UUID.test(mediaId) || !ROLES.has(role)) {
    return NextResponse.json({ error: "Invalid media reference." }, { status: 400 });
  }
  await db.query("DELETE FROM creator_project_media WHERE project_id=$1 AND media_id=$2 AND role=$3", [projectId, mediaId, role]);
  return NextResponse.json({ success: true, media: await listMedia(projectId) });
}
