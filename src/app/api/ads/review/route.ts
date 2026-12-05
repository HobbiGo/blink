import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clean(value: unknown, max = 1000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function isReviewer(userId: number) {
  return (process.env.BLINK_ADS_REVIEWER_USER_IDS || "").split(",")
    .map((value) => Number(value.trim()))
    .some((value) => Number.isSafeInteger(value) && value === userId);
}

export async function GET() {
  const session = await auth();
  const userId = Number(session?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isReviewer(userId)) return NextResponse.json({ error: "Ads reviewer permission is not configured for this account." }, { status: 403 });
  try {
    const result = await db.query(
      `SELECT c.id,c.name,c.headline,c.body,c.placement,c.campaign_type,c.budget_amount,c.currency,
              c.duration_days,c.starts_at,c.ends_at,c.review_status,c.billing_status,c.created_at,
              co.company_name,m.public_url AS creative_url,m.media_type AS creative_type,
              p.name AS product_name
       FROM blink_market_campaigns c
       JOIN companies co ON co.id=c.company_id
       JOIN media_assets m ON m.id=c.creative_media_id
       LEFT JOIN blink_products p ON p.id=c.product_id
       WHERE c.review_status='pending' AND c.status<>'cancelled'
       ORDER BY c.created_at ASC LIMIT 100`,
    );
    return NextResponse.json({ campaigns: result.rows });
  } catch (error) {
    console.error("GET /api/ads/review:", error);
    return NextResponse.json({ error: "Unable to load campaign review queue." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await auth();
  const userId = Number(session?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isReviewer(userId)) return NextResponse.json({ error: "Ads reviewer permission is not configured for this account." }, { status: 403 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  const campaignId = clean(body.campaignId, 36);
  const decision = clean(body.decision, 12);
  const note = clean(body.note, 1000);
  if (!isUuid(campaignId) || !["approve", "reject"].includes(decision)) return NextResponse.json({ error: "Provide a valid campaign and approve/reject decision." }, { status: 400 });
  if (decision === "reject" && note.length < 8) return NextResponse.json({ error: "A rejection reason of at least 8 characters is required." }, { status: 400 });

  const client = await db.connect();
  let campaign: any = null;
  try {
    await client.query("BEGIN");
    const found = await client.query("SELECT id,company_id,review_status,billing_status,status,starts_at,ends_at FROM blink_market_campaigns WHERE id=$1 FOR UPDATE", [campaignId]);
    const row = found.rows[0];
    if (!row) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    }
    if (row.status === "cancelled" || row.review_status !== "pending") {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "This campaign has already been reviewed." }, { status: 409 });
    }
    const reviewStatus = decision === "approve" ? "approved" : "rejected";
    const updated = await client.query(
      `UPDATE blink_market_campaigns
       SET review_status=$2,reviewed_by=$3,reviewed_at=NOW(),review_note=$4,
           status=CASE
             WHEN $2='approved' AND billing_status='paid' AND starts_at<=NOW() AND ends_at>NOW() THEN 'active'
             WHEN $2='approved' AND billing_status='paid' AND starts_at>NOW() AND ends_at>NOW() THEN 'scheduled'
             WHEN $2='rejected' THEN 'cancelled'
             ELSE status
           END,
           updated_at=NOW()
       WHERE id=$1
       RETURNING id,company_id,name,review_status,reviewed_at,review_note,status,billing_status`,
      [campaignId, reviewStatus, userId, note],
    );
    campaign = updated.rows[0];
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("POST /api/ads/review:", error);
    return NextResponse.json({ error: "Unable to record campaign review." }, { status: 500 });
  } finally {
    client.release();
  }

  try {
    const owners = await db.query(
      "SELECT user_id FROM company_members WHERE company_id=$1 AND membership_status='active' AND role IN ('owner','admin')",
      [campaign.company_id],
    );
    await Promise.all(owners.rows.map(async (owner: { user_id: number }) => {
      try {
        await createNotification({
          recipientId: Number(owner.user_id), actorId: userId,
          eventType: "ads.campaign_reviewed",
          title: decision === "approve" ? "Ad campaign approved" : "Ad campaign rejected",
          body: decision === "approve"
            ? "Your campaign passed review. Payment verification is still required before delivery."
            : "Your campaign was rejected: " + note.slice(0, 160),
          actionUrl: "/ads", entityType: "ad_campaign", entityId: campaignId,
          idempotencyKey: "ads-review:" + campaignId + ":" + owner.user_id,
        });
      } catch (error) { console.error("Ads review notification:", error); }
    }));
  } catch (error) { console.error("Ads review notification lookup:", error); }

  return NextResponse.json({ success: true, campaign });
}
