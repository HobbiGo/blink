import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROJECT_TYPES = new Set(["short", "long", "multimedia", "live"]);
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

export async function GET() {
  const userId = await authenticatedUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  try {
    const result = await db.query(
      `SELECT id, title, project_type, status, project_data, cover_media_id, version,
              autosaved_at, created_at, updated_at
       FROM creator_projects
       WHERE owner_id = $1 AND status <> 'archived'
       ORDER BY updated_at DESC
       LIMIT 100`,
      [userId],
    );
    return NextResponse.json({ success: true, projects: result.rows });
  } catch (error) {
    console.error("GET /api/creator/projects:", error);
    return NextResponse.json({ error: "Creator projects are not available yet. Apply the Preview Media Engine migration first." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const userId = await authenticatedUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!isRecord(body)) return NextResponse.json({ error: "Invalid project payload." }, { status: 400 });

  const projectType = typeof body.projectType === "string" ? body.projectType : "multimedia";
  const title = typeof body.title === "string" ? body.title.trim() : "Untitled project";
  const projectData = body.projectData === undefined ? {} : body.projectData;

  if (!PROJECT_TYPES.has(projectType)) return NextResponse.json({ error: "Unsupported project type." }, { status: 400 });
  if (!title || title.length > 200) return NextResponse.json({ error: "Project title must be 1–200 characters." }, { status: 400 });
  if (!isRecord(projectData)) return NextResponse.json({ error: "Project data must be an object." }, { status: 400 });

  const serialized = JSON.stringify(projectData);
  if (new TextEncoder().encode(serialized).byteLength > MAX_PROJECT_DATA_BYTES) {
    return NextResponse.json({ error: "Project draft is too large. Keep the editor state below 64 KB." }, { status: 413 });
  }

  try {
    const result = await db.query(
      `INSERT INTO creator_projects (owner_id, title, project_type, project_data, autosaved_at)
       VALUES ($1, $2, $3, $4::jsonb, now())
       RETURNING id, title, project_type, status, project_data, version, autosaved_at, created_at, updated_at`,
      [userId, title, projectType, serialized],
    );
    return NextResponse.json({ success: true, project: result.rows[0] }, { status: 201 });
  } catch (error) {
    console.error("POST /api/creator/projects:", error);
    return NextResponse.json({ error: "Creator projects are not available yet. Apply the Preview Media Engine migration first." }, { status: 503 });
  }
}
