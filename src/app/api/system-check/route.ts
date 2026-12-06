import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { isDeveloperConsoleUser } from "@/lib/system-check-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Status = "ready" | "warning" | "failed";
type Check = { id: string; label: string; status: Status; detail: string };
type ModuleSpec = { id: string; name: string; path: string; tables: string[] };

const specs: ModuleSpec[] = [
  { id: "feed", name: "BLINK Feed", path: "/feed", tables: ["feed_posts", "feed_post_media", "feed_post_destinations"] },
  { id: "market", name: "BLINK Market", path: "/market", tables: ["blink_products", "blink_rfqs", "blink_quotations", "blink_purchase_orders", "blink_purchase_order_items", "blink_sample_requests"] },
  { id: "connect", name: "BLINK Connect", path: "/connect", tables: ["user_connections", "personal_profiles"] },
  { id: "circle", name: "BLINK Circle", path: "/circle", tables: ["blink_circles", "blink_circle_members", "blink_circle_posts"] },
  { id: "hub", name: "BLINK Hub", path: "/hub", tables: ["blink_hubs", "blink_hub_members", "blink_hub_projects", "blink_hub_tasks"] },
  { id: "chat", name: "BLINK Chat", path: "/chat", tables: ["blink_conversations", "blink_conversation_members", "blink_messages"] },
  { id: "meet", name: "BLINK Meet", path: "/meet", tables: ["blink_meetings", "blink_meet_participants", "blink_meet_signals"] },
  { id: "ads", name: "BLINK Ads", path: "/ads", tables: ["blink_market_campaigns"] },
  { id: "logistics", name: "BLINK Logistics", path: "/logistics", tables: ["blink_shipments", "blink_shipment_events"] },
  { id: "finance", name: "BLINK Finance", path: "/finance", tables: ["blink_invoices", "blink_invoice_items", "blink_invoice_events", "blink_ledger_entries", "blink_ledger_transactions", "blink_payment_events"] },
];

function envCheck(id: string, label: string, names: string[], required: boolean): Check {
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length === 0) return { id, label, status: "ready", detail: "Required configuration keys are present (values are not exposed)." };
  return {
    id, label, status: required ? "failed" : "warning",
    detail: "Missing configuration: " + missing.join(", "),
  };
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
    platform.push({ id: "database", label: "Database connection", status: "ready", detail: "Database accepted a read-only connectivity query." });
  } catch {
    platform.push({ id: "database", label: "Database connection", status: "failed", detail: "Database connection/query failed. Check DATABASE_URL and database availability." });
  }

  const r2 = envCheck("r2", "Cloudflare R2", ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"], false);
  platform.push(r2);
  platform.push(envCheck("turn", "Video meeting TURN", ["TURN_URL", "TURN_USERNAME", "TURN_CREDENTIAL"], false));
  platform.push(envCheck("payments", "Payment provider", ["PAYMENT_PROVIDER_SECRET"], false));
  platform.push(envCheck("courier", "Courier tracking API", ["COURIER_API_KEY"], false));

  const tableNames = [...new Set(specs.flatMap((spec) => spec.tables))];
  let tableMap = new Map<string, boolean>();
  if (dbReady) {
    try {
      const result = await db.query(
        "SELECT name, to_regclass('public.' || name) IS NOT NULL AS present FROM unnest($1::text[]) AS name",
        [tableNames]
      );
      tableMap = new Map(result.rows.map((row: { name: string; present: boolean }) => [row.name, row.present]));
    } catch {
      tableMap = new Map(tableNames.map((name) => [name, false]));
    }
  }

  const origin = new URL(request.url).origin;
  const cookie = request.headers.get("cookie") || "";
  const modules = await Promise.all(specs.map(async (spec) => {
    const checks: Check[] = [];
    let pageStatus: Status = "warning";
    let pageDetail = "Could not verify page route.";
    try {
      const response = await fetch(new URL(spec.path, origin), {
        method: "GET",
        headers: cookie ? { cookie } : {},
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(10000),
      });
      if (response.status >= 200 && response.status < 400) {
        pageStatus = "ready";
        pageDetail = "Module page responds successfully (HTTP " + response.status + ").";
      } else if (response.status === 401 || response.status === 403 || response.status === 307 || response.status === 302) {
        pageStatus = "warning";
        pageDetail = "Page route exists but access was redirected or restricted (HTTP " + response.status + ").";
      } else {
        pageStatus = "failed";
        pageDetail = "Page returned HTTP " + response.status + ".";
      }
    } catch {
      pageStatus = "failed";
      pageDetail = "Page route could not be reached from the application server.";
    }
    checks.push({ id: spec.id + "-page", label: "Module page", status: pageStatus, detail: pageDetail });

    const missing = spec.tables.filter((name) => tableMap.get(name) !== true);
    const schemaStatus: Status = !dbReady ? "failed" : missing.length ? "failed" : "ready";
    checks.push({
      id: spec.id + "-schema",
      label: "Database schema",
      status: schemaStatus,
      detail: !dbReady ? "Skipped because database connection failed." : missing.length ? "Missing tables: " + missing.join(", ") : "All " + spec.tables.length + " required tables are present.",
    });

    const status: Status = checks.some((item) => item.status === "failed") ? "failed" : checks.some((item) => item.status === "warning") ? "warning" : "ready";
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
    summary,
    modules,
    platform,
    overall: all.some((item) => item.status === "failed") ? "failed" : all.some((item) => item.status === "warning") ? "warning" : "ready",
  }, { headers: { "Cache-Control": "no-store" } });
}
