import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROJECT_STATUSES = new Set(["draft", "ready", "archived"]);
const MAX_PROJECT_DATA_BYTES = 64 * 1024;

async function authenticatedUserId() {
  const session = await auth();
  const userId = Number(session?.user?.id);
  return Number.isSafeInteger(userId) && userId > 0 ? userId : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

type RouteContext = { params: Promise<{ projectId: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  const userId = await authenticatedUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { projectId } = await context.params;
  if (!isUuid(projectId)) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  try {
    const result = await db.query(
      `SELECT id, title, project_type, status, project_data, cover_media_id,
              version, autosaved_at, created_at, updated_at
       FROM creator_projects
       WHERE id = $1 AND owner_id = $2
       LIMIT 1`,
      [projectId, userId],
    );
    if (!result.rows[0]) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    return NextResponse.json({ success: true, project: result.rows[0] });
  } catch (error) {
    console.error("GET /api/creator/projects/[projectId]:", error);
    return NextResponse.json({ error: "Creator projects are not available yet. Apply the Preview Media Engine migration first." }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const userId = await authenticatedUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { projectId } = await context.params;
  if (!isUuid(projectId)) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!isRecord(body)) return NextResponse.json({ error: "Invalid project update." }, { status: 400 });

  const expectedVersion = Number(body.version);
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1) {
    return NextResponse.json({ error: "A valid project version is required for safe autosave." }, { status: 400 });
  }

  const assignments: string[] = [];
  const values: unknown[] = [projectId, userId, expectedVersion];
  const add = (column: string, value: unknown, cast = "") => {
    values.push(value);
    assignments.push(`${column} = $${values.length}${cast}`);
  };

  if (body.title !== undefined) {
    if (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 200) {
      return NextResponse.json({ error: "Project title must be 1–200 characters." }, { status: 400 });
    }
    add("title", body.title.trim());
  }

  if (body.projectData !== undefined) {
    if (!isRecord(body.projectData)) return NextResponse.json({ error: "Project data must be an object." }, { status: 400 });
    const serialized = JSON.stringify(body.projectData);
    if (new TextEncoder().encode(serialized).byteLength > MAX_PROJECT_DATA_BYTES) {
      return NextResponse.json({ error: "Project draft is too large. Keep the editor state below 64 KB." }, { status: 413 });
    }
    add("project_data", serialized, "::jsonb");
  }

  if (body.status !== undefined) {
    if (typeof body.status !== "string" || !PROJECT_STATUSES.has(body.status)) {
      return NextResponse.json({ error: "Invalid project status." }, { status: 400 });
    }
    add("status", body.status);
  }

  if (body.coverMediaId !== undefined) {
    if (body.coverMediaId !== null && !isUuid(body.coverMediaId)) {
      return NextResponse.json({ error: "Invalid cover media ID." }, { status: 400 });
    }
    if (typeof body.coverMediaId === "string") {
      const owned = await db.query(
        "SELECT id FROM media_assets WHERE id = $1 AND user_id = $2 LIMIT 1",
        [body.coverMediaId, userId],
      );
      if (!owned.rows[0]) return NextResponse.json({ error: "Cover media not found." }, { status: 404 });
    }
    add("cover_media_id", body.coverMediaId);
  }

  if (assignments.length === 0) return NextResponse.json({ error: "No project changes supplied." }, { status: 400 });

  assignments.push("version = version + 1", "updated_at = now()", "autosaved_at = now()");
  try {
    const result = await db.query(
      `UPDATE creator_projects
       SET ${assignments.join(", ")}
       WHERE id = $1 AND owner_id = $2 AND version = $3
       RETURNING id, title, project_type, status, project_data, cover_media_id,
                 version, autosaved_at, created_at, updated_at`,
      values,
    );
    if (!result.rows[0]) {
      return NextResponse.json({ error: "Draft changed elsewhere or no longer exists. Reload the latest version before saving again.", code: "VERSION_CONFLICT" }, { status: 409 });
    }
    return NextResponse.json({ success: true, project: result.rows[0] });
  } catch (error) {
    console.error("PATCH /api/creator/projects/[projectId]:", error);
    return NextResponse.json({ error: "Creator projects are not available yet. Apply the Preview Media Engine migration first." }, { status: 503 });
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const userId = await authenticatedUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { projectId } = await context.params;
  if (!isUuid(projectId)) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  try {
    const result = await db.query(
      `UPDATE creator_projects
       SET status = 'archived', version = version + 1, updated_at = now()
       WHERE id = $1 AND owner_id = $2 AND status <> 'archived'
       RETURNING id`,
      [projectId, userId],
    );
    if (!result.rows[0]) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    return NextResponse.json({ success: true, archived: true });
  } catch (error) {
    console.error("DELETE /api/creator/projects/[projectId]:", error);
    return NextResponse.json({ error: "Creator projects are not available yet. Apply the Preview Media Engine migration first." }, { status: 503 });
  }
}
