import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { isDeveloperConsoleUser } from "@/lib/system-check-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Status = "ready" | "warning" | "failed";
type Check = { id: string; label: string; status: Status; detail: string };
type ModuleSpec = { id: string; name: string; path: string; tables: string[] };

const requiredMigrations = [
  "20261203_create_chat.sql",
  "20261203_create_notifications.sql",
  "20261203_create_user_connections.sql",
  "20261204_add_feed_engagement_account_context.sql",
  "20261206_blin9_public_ids_and_company_connections.sql",
  "20261213_blin9_social_feed_alignment.sql",
  "20261213_feed_media_layout.sql",
  "20261213_media_engine_foundation.sql",
  "20261213_media_probe_metadata.sql",
  "20261213_media_audio_metadata.sql",
  "20261213_feed_audio_attachments.sql",
  "20261213_media_audio_captions.sql",
  "20261213_media_auto_cut.sql",
  "20261213_creator_ai_image_quota.sql",
  "20261213_creator_live_studio.sql",
  "20261213_live_room_starting_status.sql",
  "20261215_blin9_live_interactions_and_activity.sql",
  "20261215_media_worker_heartbeat.sql",
  "20261215_backfill_personal_accounts.sql",
];

const specs: ModuleSpec[] = [
  { id: "feed", name: "BLIN9 Feed & Engagement", path: "/feed", tables: ["feed_posts", "feed_post_media", "feed_post_destinations", "feed_likes", "feed_comments", "feed_follows"] },
  { id: "profile", name: "Personal Profile", path: "/account", tables: ["personal_profiles", "user_account_settings", "feed_follows"] },
  { id: "creator", name: "Creator Studio", path: "/creator-studio", tables: ["creator_projects", "creator_project_media", "media_assets"] },
  { id: "live", name: "Live Studio", path: "/live", tables: ["blin9_live_rooms", "blin9_live_chat_messages", "blin9_live_events", "blin9_live_polls", "blin9_live_poll_votes", "blin9_live_questions"] },
  { id: "media", name: "Media Engine", path: "/creator-studio", tables: ["media_assets", "media_upload_intents", "media_asset_variants", "media_processing_jobs", "media_worker_heartbeats"] },
  { id: "chat", name: "Personal Chat", path: "/chat", tables: ["blink_conversations", "blink_conversation_members", "blink_messages"] },
  { id: "connect", name: "Personal Connect", path: "/connect", tables: ["user_connections", "personal_profiles"] },
  { id: "following", name: "Following", path: "/following", tables: ["feed_follows", "personal_profiles"] },
  { id: "notifications", name: "Notifications", path: "/notifications", tables: ["notifications"] },
  { id: "search", name: "Discover & Search", path: "/search", tables: ["personal_profiles", "users"] },
];

function envCheck(id: string, label: string, names: string[], required: boolean): Check {
  const missing = names.filter((name) => !process.env[name]);
  return missing.length
    ? { id, label, status: required ? "failed" : "warning", detail: "Missing configuration: " + missing.join(", ") }
    : { id, label, status: "ready", detail: "Required configuration keys are present; secret values are not exposed." };
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isDeveloperConsoleUser(session.user.email)) {
    return NextResponse.json({ error: "Developer access required." }, { status: 403 });
  }

  const platform: Check[] = [];
  let dbReady = false;
  try {
    await db.query("SELECT 1 AS ok");
    dbReady = true;
    platform.push({ id: "database", label: "Database connection", status: "ready", detail: "Read-only database connectivity check passed." });
  } catch {
    platform.push({ id: "database", label: "Database connection", status: "failed", detail: "Database connection/query failed." });
  }

  platform.push(envCheck("r2", "Cloudflare R2", ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"], true));
  platform.push(envCheck("livekit", "LiveKit", ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"], true));

  const tableNames = [...new Set(specs.flatMap((spec) => spec.tables))];
  let tableMap = new Map<string, boolean>();
  if (dbReady) {
    try {
      const result = await db.query(
        "SELECT name, to_regclass('public.' || name) IS NOT NULL AS present FROM unnest($1::text[]) AS name",
        [tableNames],
      );
      tableMap = new Map(result.rows.map((row: { name: string; present: boolean }) => [row.name, resultBoolean(row.present)]));
    } catch {
      tableMap = new Map(tableNames.map((name) => [name, false]));
    }
  }

  const migrationCheck: Check = { id: "migrations", label: "BLIN9 Preview migrations", status: "failed", detail: "Migration history could not be verified." };
  if (dbReady) {
    try {
      const result = await db.query(
        "SELECT migration_name FROM public.blin9_preview_schema_migrations WHERE migration_name = ANY($1::text[])",
        [requiredMigrations],
      );
      const applied = new Set(result.rows.map((row: { migration_name: string }) => row.migration_name));
      const missing = requiredMigrations.filter((name) => !applied.has(name));
      Object.assign(migrationCheck, {
        status: missing.length ? "failed" : "ready",
        detail: missing.length ? "Not recorded as applied: " + missing.join(", ") : "All " + requiredMigrations.length + " required BLIN9 Preview migrations are recorded.",
      });
    } catch {
      Object.assign(migrationCheck, { status: "failed", detail: "Migration ledger is missing or unreadable. Do not assume the schema is current." });
    }
  }
  platform.push(migrationCheck);

  if (dbReady) {
    try {
      const queue = await db.query("SELECT status, COUNT(*)::int AS count FROM public.media_processing_jobs GROUP BY status");
      const counts = Object.fromEntries(queue.rows.map((row: { status: string; count: number }) => [row.status, Number(row.count)]));
      platform.push({
        id: "media-queue",
        label: "Media processing queue",
        status: "ready",
        detail: "Queue reachable. " + Number(counts.queued || 0) + " queued, " + Number(counts.processing || 0) + " processing, " + Number(counts.failed || 0) + " failed.",
      });
    } catch {
      platform.push({ id: "media-queue", label: "Media processing queue", status: "failed", detail: "Media processing queue is unavailable; verify Preview migrations." });
    }
  }

  if (dbReady) {
    try {
      const heartbeat = await db.query(
        `SELECT worker_id, last_seen_at, last_error, active_job_id
         FROM public.media_worker_heartbeats
         ORDER BY last_seen_at DESC LIMIT 1`,
      );
      const row = heartbeat.rows[0];
      const recent = row && Date.now() - new Date(row.last_seen_at).getTime() < 90000;
      const healthy = Boolean(recent && !row.last_error);
      platform.push({
        id: "media-worker",
        label: "Media Processor runtime",
        status: healthy ? "ready" : row ? "failed" : "warning",
        detail: !row ? "No worker heartbeat received. The worker service is not confirmed running."
          : !recent ? "Last worker heartbeat is older than 90 seconds."
          : row.last_error ? "Worker queue error: " + String(row.last_error).slice(0, 300)
          : "Worker heartbeat is current; " + (row.active_job_id ? "a media job is processing." : "queue polling is active."),
      });
    } catch {
      platform.push({ id: "media-worker", label: "Media Processor runtime", status: "failed", detail: "Worker heartbeat table is unavailable; apply the Preview worker migration." });
    }
  }

  const origin = new URL(request.url).origin;
  const cookie = request.headers.get("cookie") || "";
  const modules = await Promise.all(specs.map(async (spec) => {
    const checks: Check[] = [];
    const missing = spec.tables.filter((name) => tableMap.get(name) !== true);
    checks.push({
      id: spec.id + "-schema",
      label: "Database schema",
      status: !dbReady || missing.length ? "failed" : "ready",
      detail: !dbReady ? "Skipped because database connection failed." : missing.length ? "Missing tables: " + missing.join(", ") : "All " + spec.tables.length + " required tables are present.",
    });

    try {
      const response = await fetch(new URL(spec.path, origin), {
        method: "GET",
        headers: cookie ? { cookie } : {},
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
      });
      const status: Status = response.status >= 200 && response.status < 400 ? "ready"
        : [401, 403, 307, 302].includes(response.status) ? "warning" : "failed";
      checks.push({
        id: spec.id + "-page",
        label: "Module route",
        status,
        detail: status === "ready" ? "Page returned HTTP " + response.status + "." :
          status === "warning" ? "Route exists but requires a different session or access level (HTTP " + response.status + ")." :
          "Route returned HTTP " + response.status + ".",
      });
    } catch {
      checks.push({ id: spec.id + "-page", label: "Module route", status: "failed", detail: "Page route could not be reached from the application server." });
    }

    const status: Status = checks.some((item) => item.status === "failed") ? "failed"
      : checks.some((item) => item.status === "warning") ? "warning" : "ready";
    return { id: spec.id, name: spec.name, status, checks };
  }));

  const all = [...platform, ...modules.flatMap((module) => module.checks)];
  const summary = {
    ready: modules.filter((module) => module.status === "ready").length,
    warning: modules.filter((module) => module.status === "warning").length,
    failed: modules.filter((module) => module.status === "failed").length,
    total: modules.length,
  };

  return NextResponse.json({
    checkedAt: new Date().toISOString(),
    product: "BLIN9",
    summary,
    modules,
    platform,
    overall: all.some((item) => item.status === "failed") ? "failed" : all.some((item) => item.status === "warning") ? "warning" : "ready",
  }, { headers: { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" } });
}

function resultBoolean(value: unknown) {
  return value === true || value === "t";
}
