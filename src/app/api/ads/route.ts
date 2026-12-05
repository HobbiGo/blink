import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_DURATIONS = [1,3,7,14,30,90];

async function currentUserId() {
  const session = await auth();
  const id = Number(session?.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function clean(value: unknown, max = 2000) {
  return typeof value === "string" ? value.trim().slice(0,max) : "";
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function validCurrency(value: string) {
  return /^[A-Z]{3}$/.test(value);
}

function parseStart(value: unknown): Date | null {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.getTime() < Date.now() - 5 * 60 * 1000) return null;
  return date;
}

async function activeCompany(userId: number) {
  const result = await db.query(
    `SELECT c.id,c.company_name,cm.role
     FROM user_account_settings s
     JOIN companies c ON c.id=s.active_company_id
     JOIN company_members cm
       ON cm.company_id=c.id AND cm.user_id=s.user_id AND cm.membership_status='active'
     WHERE s.user_id=$1 AND s.active_account_type='company' AND c.status='active'
     LIMIT 1`,
    [userId],
  );
  return result.rows[0] || null;
}

function canManage(company: { role: string } | null) {
  return Boolean(company && ["owner","admin"].includes(company.role));
}

async function refreshCampaignStatuses() {
  await db.query(
    `UPDATE blink_market_campaigns
     SET status='completed',updated_at=NOW()
     WHERE status IN ('scheduled','active') AND ends_at<=NOW()`,
  );
  await db.query(
    `UPDATE blink_market_campaigns
     SET status='active',updated_at=NOW()
     WHERE status='scheduled'
       AND starts_at<=NOW() AND ends_at>NOW()
       AND review_status='approved' AND billing_status='paid'`,
  );
}

export async function GET(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error:"Authentication required." },{status:401});

  try {
    const company = await activeCompany(userId);
    const view = clean(request.nextUrl.searchParams.get("view"),24);

    if (view === "products") {
      if (!company) return NextResponse.json({ products:[] });
      const products = await db.query(
        `SELECT id,name,category,price,currency,listing_expires_at
         FROM blink_products
         WHERE company_id=$1 AND status='published'
           AND (listing_expires_at IS NULL OR listing_expires_at>NOW())
         ORDER BY name ASC LIMIT 200`,
        [company.id],
      );
      return NextResponse.json({ products:products.rows });
    }

    if (!company) return NextResponse.json({ campaigns:[] });

    await refreshCampaignStatuses();
    const campaigns = await db.query(
      `SELECT c.*,p.name AS product_name,m.public_url AS creative_url,m.media_type AS creative_type
       FROM blink_market_campaigns c
       LEFT JOIN blink_products p ON p.id=c.product_id
       JOIN media_assets m ON m.id=c.creative_media_id
       WHERE c.company_id=$1
       ORDER BY c.created_at DESC LIMIT 100`,
      [company.id],
    );
    return NextResponse.json({ campaigns:campaigns.rows,companyName:company.company_name,role:company.role });
  } catch (error) {
    console.error("GET /api/ads:",error);
    return NextResponse.json({ error:"Unable to load campaign manager." },{status:500});
  }
}

export async function POST(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error:"Authentication required." },{status:401});

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error:"Invalid request body." },{status:400});
  }

  const action = clean(body.action,24);
  if (action !== "createCampaign") {
    return NextResponse.json({ error:"Unknown campaign action." },{status:400});
  }

  try {
    const company = await activeCompany(userId);
    if (!canManage(company)) {
      return NextResponse.json({ error:"An active company Owner/Admin account is required." },{status:403});
    }

    const campaignType = clean(body.campaignType,24);
    const name = clean(body.name,160);
    const headline = clean(body.headline,180);
    const bodyText = clean(body.body,2000);
    const placement = clean(body.placement,24) || "feed";
    const productId = body.productId ? clean(body.productId,36) : null;
    const creativeMediaId = clean(body.creativeMediaId,36);
    const durationDays = Number(body.durationDays);
    const startsAt = parseStart(body.startsAt);
    const budgetAmount = body.budgetAmount === "" || body.budgetAmount === null || body.budgetAmount === undefined
      ? 0 : Number(body.budgetAmount);
    const currency = clean(body.currency,3).toUpperCase() || "USD";
    const destinationUrl = clean(body.destinationUrl,1000);

    if (!["advertisement","product_promotion"].includes(campaignType) ||
        name.length < 3 || headline.length < 3 ||
        !["feed","marketplace","sidebar"].includes(placement) ||
        !ALLOWED_DURATIONS.includes(durationDays) ||
        !startsAt || !isUuid(creativeMediaId) ||
        !Number.isFinite(budgetAmount) || budgetAmount <= 0 ||
        !validCurrency(currency) ||
        (campaignType === "product_promotion" && (!productId || !isUuid(productId))) ||
        (campaignType === "advertisement" && productId)) {
      return NextResponse.json({ error:"Check campaign type, name, creative, placement, duration, start time, budget and currency." },{status:400});
    }

    if (destinationUrl) {
      try {
        const url = new URL(destinationUrl);
        if (!["https:","http:"].includes(url.protocol)) throw new Error("Unsupported protocol");
      } catch {
        return NextResponse.json({ error:"Destination URL must be a valid HTTP or HTTPS link." },{status:400});
      }
    }

    const media = await db.query(
      `SELECT id FROM media_assets
       WHERE id=$1 AND user_id=$2 AND category='ad'
         AND media_type IN ('image','video')`,
      [creativeMediaId,userId],
    );
    if (!media.rows[0]) {
      return NextResponse.json({ error:"Upload and verify an Ads creative owned by your BLINK account first." },{status:400});
    }

    const endsAt = new Date(startsAt.getTime() + durationDays * 24 * 60 * 60 * 1000);

    if (campaignType === "product_promotion") {
      const product = await db.query(
        `SELECT id,listing_expires_at FROM blink_products
         WHERE id=$1 AND company_id=$2 AND status='published'
           AND (listing_expires_at IS NULL OR listing_expires_at>NOW())`,
        [productId,company!.id],
      );
      if (!product.rows[0]) {
        return NextResponse.json({ error:"Choose an active product listing owned by your company." },{status:404});
      }
      if (product.rows[0].listing_expires_at &&
          new Date(product.rows[0].listing_expires_at).getTime() < endsAt.getTime()) {
        return NextResponse.json({ error:"Renew the product listing so it remains active throughout the promotion. Listing lifetime stays separate from promotion duration." },{status:400});
      }
    }

    const result = await db.query(
      `INSERT INTO blink_market_campaigns
        (company_id,created_by,campaign_type,product_id,name,headline,body,
         placement,creative_media_id,destination_url,duration_days,starts_at,ends_at,
         budget_amount,currency,status,review_status,billing_status)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'draft','pending','unpaid')
       RETURNING *`,
      [company!.id,userId,campaignType,productId,name,headline,bodyText,placement,
       creativeMediaId,destinationUrl||null,durationDays,startsAt,endsAt,budgetAmount,currency],
    );

    return NextResponse.json({
      campaign:result.rows[0],
      notice:"Campaign saved as a draft. It will not run until review is approved and payment is verified.",
    },{status:201});
  } catch (error) {
    console.error("POST /api/ads:",error);
    return NextResponse.json({ error:"Unable to create campaign draft." },{status:500});
  }
}

export async function PATCH(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error:"Authentication required." },{status:401});

  const body = await request.json().catch(() => null);
  const campaignId = clean(body?.campaignId,36);
  const action = clean(body?.action,24);
  if (!isUuid(campaignId) || !["cancelCampaign","scheduleCampaign","pauseCampaign","resumeCampaign"].includes(action)) {
    return NextResponse.json({ error:"Invalid campaign action." },{status:400});
  }

  try {
    const company = await activeCompany(userId);
    if (!canManage(company)) return NextResponse.json({ error:"Only a company Owner/Admin can manage campaigns." },{status:403});

    let result;
    if (action === "cancelCampaign") {
      result = await db.query(
        `UPDATE blink_market_campaigns
         SET status='cancelled',updated_at=NOW()
         WHERE id=$1 AND company_id=$2 AND status IN ('draft','scheduled','paused','active')
         RETURNING id,status`,
        [campaignId,company!.id],
      );
    } else if (action === "scheduleCampaign") {
      result = await db.query(
        `UPDATE blink_market_campaigns
         SET status=CASE WHEN starts_at<=NOW() THEN 'active' ELSE 'scheduled' END,
             updated_at=NOW()
         WHERE id=$1 AND company_id=$2 AND status='draft'
           AND review_status='approved' AND billing_status='paid'
           AND ends_at>NOW()
         RETURNING id,status`,
        [campaignId,company!.id],
      );
    } else if (action === "pauseCampaign") {
      result = await db.query(
        `UPDATE blink_market_campaigns
         SET status='paused',updated_at=NOW()
         WHERE id=$1 AND company_id=$2 AND status IN ('scheduled','active')
         RETURNING id,status`,
        [campaignId,company!.id],
      );
    } else {
      result = await db.query(
        `UPDATE blink_market_campaigns
         SET status=CASE WHEN starts_at<=NOW() THEN 'active' ELSE 'scheduled' END,
             updated_at=NOW()
         WHERE id=$1 AND company_id=$2 AND status='paused'
           AND review_status='approved' AND billing_status='paid'
           AND ends_at>NOW()
         RETURNING id,status`,
        [campaignId,company!.id],
      );
    }

    if (!result.rows[0]) {
      return NextResponse.json({ error:"Campaign not found or its review, payment or lifecycle state does not allow this action." },{status:404});
    }
    return NextResponse.json({ campaign:result.rows[0] });
  } catch (error) {
    console.error("PATCH /api/ads:",error);
    return NextResponse.json({ error:"Unable to update campaign." },{status:500});
  }
}
