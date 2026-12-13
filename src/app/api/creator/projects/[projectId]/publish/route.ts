import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function getUserId() {
  const session = await auth();
  const id = Number(session?.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function POST(request: NextRequest, context: { params: Promise<{ projectId: string }> }) {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { projectId } = await context.params;
  if (!UUID.test(projectId)) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid payload");
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid publish request." }, { status: 400 });
  }

  const visibility = body.visibility === "private" ? "private" : "public";
  const client = await db.connect();
  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    const projectResult = await client.query(
      `SELECT id, title, project_type, status, project_data, version
       FROM creator_projects
       WHERE id=$1 AND owner_id=$2
       FOR UPDATE`,
      [projectId, userId],
    );
    const project = projectResult.rows[0];
    if (!project) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    if (project.status === "published") {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return NextResponse.json({ error: "Project has already been published." }, { status: 409 });
    }
    if (project.status === "archived") {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return NextResponse.json({ error: "Archived projects cannot be published. Restore the project first." }, { status: 409 });
    }

    const mediaResult = await client.query(
      `SELECT ma.id, ma.media_type
       FROM creator_project_media cpm
       JOIN media_assets ma ON ma.id=cpm.media_id
       WHERE cpm.project_id=$1 AND ma.user_id=$2 AND ma.category='feed'
       GROUP BY ma.id, ma.media_type
       ORDER BY MIN(CASE WHEN cpm.role = 'audio' THEN 1 ELSE 0 END),
                MIN(cpm.position), MIN(cpm.created_at)`,
      [projectId, userId],
    );
    const media = mediaResult.rows;
    if (media.length > 5) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return NextResponse.json({ error: "Feed supports up to 5 attachments. Remove extra media from this project before publishing." }, { status: 400 });
    }

    const projectData = project.project_data && typeof project.project_data === "object" ? project.project_data : {};
    const caption = typeof projectData.caption === "string" ? projectData.caption.trim() : "";
    // Creator scripts and production notes remain private; only the explicit caption is published.
    const content = caption;
    if (!content && media.length === 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return NextResponse.json({ error: "Add a caption or at least one media file before publishing." }, { status: 400 });
    }
    if (content.length > 5000) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return NextResponse.json({ error: "Feed caption cannot exceed 5,000 characters." }, { status: 400 });
    }

    const postType = media.some((item: { media_type: string }) => item.media_type === "video")
      ? "video"
      : media.some((item: { media_type: string }) => item.media_type === "image")
        ? "image"
        : "text";

    const postResult = await client.query(
      `INSERT INTO feed_posts
       (author_id, publisher_type, company_id, title, content, visibility, post_type,
        status, moderation_status, published_at)
       VALUES ($1,'personal',NULL,$2,$3,$4,$5,'published','approved',now())
       RETURNING id, title, content, post_type, visibility, published_at`,
      [userId, project.title, content, visibility, postType],
    );
    const post = postResult.rows[0];

    for (let index = 0; index < media.length; index += 1) {
      await client.query(
        "INSERT INTO feed_post_media (post_id,media_id,position) VALUES ($1,$2,$3)",
        [post.id, media[index].id, index],
      );
    }
    if (visibility === "public") {
      await client.query(
        "INSERT INTO feed_post_destinations (post_id,destination_type,company_id) VALUES ($1,'public',NULL)",
        [post.id],
      );
    }

    await client.query(
      "UPDATE creator_projects SET status='published', version=version+1, updated_at=now() WHERE id=$1 AND owner_id=$2",
      [projectId, userId],
    );

    await client.query("COMMIT");
    transactionStarted = false;
    return NextResponse.json({ success: true, post, message: "Project berhasil diterbitkan ke BLIN9 Feed." }, { status: 201 });
  } catch (error) {
    if (transactionStarted) await client.query("ROLLBACK").catch(() => undefined);
    console.error("POST creator project publish:", error);
    return NextResponse.json({ error: "Project belum dapat diterbitkan. Periksa kembali media dan coba lagi." }, { status: 500 });
  } finally {
    client.release();
  }
}
