import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CompanyContext = { id: string; role: string } | null;

async function currentUserId() {
  const session = await auth();
  const id = Number(session?.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function text(value: unknown, max = 2000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function positiveInteger(value: unknown, fallback = 0) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : fallback;
}

function validCurrency(value: string) {
  return /^[A-Z]{3}$/.test(value);
}

function validDate(value: unknown): Date | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) || date.getTime() <= Date.now() ? undefined : date;
}

async function activeCompany(userId: number): Promise<CompanyContext> {
  const result = await db.query(
    `SELECT c.id, cm.role
     FROM user_account_settings s
     JOIN companies c ON c.id = s.active_company_id
     JOIN company_members cm
       ON cm.company_id = c.id
      AND cm.user_id = s.user_id
      AND cm.membership_status = 'active'
     WHERE s.user_id = $1
       AND s.active_account_type = 'company'
       AND c.status = 'active'
     LIMIT 1`,
    [userId],
  );
  return result.rows[0] || null;
}

function canManageCompany(company: CompanyContext) {
  return Boolean(company && ["owner", "admin"].includes(company.role));
}

async function expireListings() {
  await db.query(
    `UPDATE blink_products
     SET status = 'expired', updated_at = NOW()
     WHERE status = 'published'
       AND listing_expires_at IS NOT NULL
       AND listing_expires_at <= NOW()`,
  );
}

export async function GET(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const view = text(request.nextUrl.searchParams.get("view"), 24) || "products";
  const query = text(request.nextUrl.searchParams.get("q"), 80);

  try {
    const company = await activeCompany(userId);

    if (view === "products" || view === "following") {
      await expireListings();
      const result = await db.query(
        `SELECT p.id, p.company_id, p.name, p.description, p.category, p.sku,
                p.price, p.currency, p.moq, p.stock_quantity, p.listing_expires_at,
                p.created_at, c.company_name, c.country, c.city,
                EXISTS (SELECT 1 FROM feed_follows ff WHERE ff.follower_user_id = $2 AND ff.target_type = 'company' AND ff.target_company_id = p.company_id) AS is_following,
                COALESCE((
                  SELECT json_agg(json_build_object('id', ma.id, 'url', ma.public_url) ORDER BY bpm.position)
                  FROM blink_product_media bpm
                  JOIN media_assets ma ON ma.id = bpm.media_id
                  WHERE bpm.product_id = p.id
                ), '[]'::json) AS images
         FROM blink_products p
         JOIN companies c ON c.id = p.company_id
         WHERE p.status = 'published'
           AND (p.listing_expires_at IS NULL OR p.listing_expires_at > NOW())
           AND ($1 = '' OR p.name ILIKE '%' || $1 || '%'
                OR p.description ILIKE '%' || $1 || '%'
                OR p.category ILIKE '%' || $1 || '%'
                OR c.company_name ILIKE '%' || $1 || '%')
           AND (NOT $3::boolean OR EXISTS (
             SELECT 1 FROM feed_follows ff
             WHERE ff.follower_user_id = $2 AND ff.target_type = 'company'
               AND ff.target_company_id = p.company_id
           ))
         ORDER BY p.created_at DESC
         LIMIT 60`,
        [query, userId, view === "following"],
      );
      // Promote eligible scheduled campaigns and expire completed ones before delivery.
      await db.query(
        `UPDATE blink_market_campaigns
         SET status='completed',updated_at=NOW()
         WHERE status IN ('scheduled','active') AND ends_at<=NOW()`,
      );
      await db.query(
        `UPDATE blink_market_campaigns
         SET status='active',updated_at=NOW()
         WHERE status='scheduled' AND starts_at<=NOW() AND ends_at>NOW()
           AND review_status='approved' AND billing_status='paid'`,
      );
      const sponsoredResult = await db.query(
        `SELECT c.id,c.headline,c.body,c.destination_url,c.campaign_type,c.product_id,
                co.company_name,ma.public_url AS creative_url,ma.media_type AS creative_type,
                p.name AS product_name
         FROM blink_market_campaigns c
         JOIN companies co ON co.id=c.company_id
         JOIN media_assets ma ON ma.id=c.creative_media_id
         LEFT JOIN blink_products p ON p.id=c.product_id
         WHERE c.placement='marketplace'
           AND c.status='active'
           AND c.review_status='approved'
           AND c.billing_status='paid'
           AND c.starts_at<=NOW() AND c.ends_at>NOW()
           AND co.status='active'
         ORDER BY c.starts_at DESC
         LIMIT 6`,
      );
      return NextResponse.json({ products: result.rows, sponsoredCampaigns: sponsoredResult.rows });
    }

    if (view === "my-products") {
      if (!company) return NextResponse.json({ products: [] });
      await expireListings();
      const result = await db.query(
        `SELECT p.id, p.name, p.description, p.category, p.price, p.currency, p.moq,
                p.stock_quantity, p.status, p.listing_expires_at, p.created_at,
                COALESCE((
                  SELECT json_agg(json_build_object('id', ma.id, 'url', ma.public_url) ORDER BY bpm.position)
                  FROM blink_product_media bpm
                  JOIN media_assets ma ON ma.id = bpm.media_id
                  WHERE bpm.product_id = p.id
                ), '[]'::json) AS images
         FROM blink_products p
         WHERE p.company_id = $1
         ORDER BY p.created_at DESC
         LIMIT 100`,
        [company.id],
      );
      return NextResponse.json({ products: result.rows });
    }

    if (view === "rfqs") {
      const result = await db.query(
        `SELECT r.id, r.buyer_company_id, r.product_id, r.title, r.requirements,
                r.quantity, r.target_currency, r.target_price, r.deadline, r.created_at,
                c.company_name AS buyer_company, p.name AS product_name
         FROM blink_rfqs r
         JOIN companies c ON c.id = r.buyer_company_id
         LEFT JOIN blink_products p ON p.id = r.product_id
         WHERE r.status = 'open'
           AND ($1::uuid IS NULL OR r.buyer_company_id <> $1)
           AND (r.deadline IS NULL OR r.deadline > NOW())
           AND ($2 = '' OR r.title ILIKE '%' || $2 || '%'
                OR r.requirements ILIKE '%' || $2 || '%'
                OR c.company_name ILIKE '%' || $2 || '%')
         ORDER BY r.created_at DESC
         LIMIT 60`,
        [company?.id ?? null, query],
      );
      return NextResponse.json({ rfqs: result.rows });
    }

    if (view === "my-rfqs") {
      if (!company) return NextResponse.json({ rfqs: [] });
      const result = await db.query(
        `SELECT r.id, r.title, r.requirements, r.quantity, r.target_currency,
                r.target_price, r.deadline, r.status, r.created_at,
                p.name AS product_name,
                COALESCE((
                  SELECT json_agg(json_build_object(
                    'id', q.id, 'supplier_company_id', q.supplier_company_id,
                    'supplier_company', sc.company_name, 'unit_price', q.unit_price,
                    'currency', q.currency, 'quantity', q.quantity,
                    'lead_time_days', q.lead_time_days, 'notes', q.notes,
                    'status', q.status, 'created_at', q.created_at,
                    'purchase_order_id', (SELECT po.id FROM blink_purchase_orders po WHERE po.quotation_id=q.id LIMIT 1)
                  ) ORDER BY q.created_at DESC)
                  FROM blink_quotations q
                  JOIN companies sc ON sc.id = q.supplier_company_id
                  WHERE q.rfq_id = r.id
                ), '[]'::json) AS quotations
         FROM blink_rfqs r
         LEFT JOIN blink_products p ON p.id = r.product_id
         WHERE r.buyer_company_id = $1
         ORDER BY r.created_at DESC
         LIMIT 60`,
        [company.id],
      );
      return NextResponse.json({ rfqs: result.rows });
    }

    if (view === "my-quotes") {
      if (!company) return NextResponse.json({ quotations: [] });
      const result = await db.query(
        `SELECT q.id, q.rfq_id, q.unit_price, q.currency, q.quantity,
                q.lead_time_days, q.notes, q.status, q.created_at, q.updated_at,
                r.title AS rfq_title, r.status AS rfq_status,
                c.company_name AS buyer_company
         FROM blink_quotations q
         JOIN blink_rfqs r ON r.id = q.rfq_id
         JOIN companies c ON c.id = r.buyer_company_id
         WHERE q.supplier_company_id = $1
         ORDER BY q.updated_at DESC
         LIMIT 60`,
        [company.id],
      );
      return NextResponse.json({ quotations: result.rows });
    }

    return NextResponse.json({ error: "Unknown Market view." }, { status: 400 });
  } catch (error) {
    console.error("GET /api/market:", error);
    return NextResponse.json({ error: "Unable to load Market data." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const action = text(body.action, 32);

  try {
    const company = await activeCompany(userId);

    if (action === "createProduct") {
      if (!canManageCompany(company)) {
        return NextResponse.json({ error: "An active company Owner/Admin account is required to list products." }, { status: 403 });
      }

      const name = text(body.name, 180);
      const description = text(body.description, 4000);
      const category = text(body.category, 100);
      const sku = text(body.sku, 80);
      const currency = text(body.currency, 3).toUpperCase() || "USD";
      const price = body.price === null || body.price === "" || body.price === undefined ? null : Number(body.price);
      const moq = positiveInteger(body.moq, 1);
      const stock = body.stock === null || body.stock === "" || body.stock === undefined ? null : Number(body.stock);
      const expiry = validDate(body.listingExpiresAt);

      if (!name || !validCurrency(currency) || !moq ||
          (price !== null && (!Number.isFinite(price) || price < 0)) ||
          (stock !== null && (!Number.isSafeInteger(stock) || stock < 0)) ||
          expiry === undefined) {
        return NextResponse.json({ error: "Check product name, price, currency, MOQ, stock and listing expiry." }, { status: 400 });
      }

      const mediaIds = Array.isArray(body.mediaIds)
        ? body.mediaIds.map((value: unknown) => text(value, 36))
        : [];
      if (mediaIds.length > 5 || mediaIds.some((id: string) => !/^[0-9a-f-]{36}$/i.test(id)) ||
          new Set(mediaIds).size !== mediaIds.length) {
        return NextResponse.json({ error: "Attach up to five valid product images." }, { status: 400 });
      }

      const client = await db.connect();
      try {
        await client.query("BEGIN");
        if (mediaIds.length) {
          const ownedMedia = await client.query(
            `SELECT id FROM media_assets
             WHERE id = ANY($1::uuid[]) AND user_id = $2 AND category = 'product'
             FOR UPDATE`,
            [mediaIds, userId],
          );
          if (ownedMedia.rows.length !== mediaIds.length) {
            await client.query("ROLLBACK");
            return NextResponse.json({ error: "One or more product images are invalid or not owned by your account." }, { status: 403 });
          }
        }

        const result = await client.query(
          `INSERT INTO blink_products
            (company_id, created_by, name, description, category, sku, price,
             currency, moq, stock_quantity, status, listing_expires_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'published', $11)
           RETURNING *`,
          [company!.id, userId, name, description, category || null, sku || null,
           price, currency, moq, stock, expiry],
        );
        const product = result.rows[0];
        for (let index = 0; index < mediaIds.length; index += 1) {
          await client.query(
            `INSERT INTO blink_product_media (product_id, media_id, position)
             VALUES ($1, $2, $3)`,
            [product.id, mediaIds[index], index],
          );
        }
        await client.query("COMMIT");
        return NextResponse.json({ product, mediaCount: mediaIds.length }, { status: 201 });
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    }

    if (action === "createRfq") {
      if (!company) {
        return NextResponse.json({ error: "Switch to an active Company Account to submit an RFQ." }, { status: 403 });
      }

      const title = text(body.title, 180);
      const requirements = text(body.requirements, 4000);
      const quantity = positiveInteger(body.quantity);
      const currency = text(body.currency, 3).toUpperCase() || "USD";
      const targetPrice = body.targetPrice === "" || body.targetPrice === null || body.targetPrice === undefined
        ? null : Number(body.targetPrice);
      const deadline = validDate(body.deadline);

      if (!title || !quantity || !validCurrency(currency) ||
          (targetPrice !== null && (!Number.isFinite(targetPrice) || targetPrice < 0)) ||
          deadline === undefined) {
        return NextResponse.json({ error: "Check RFQ title, quantity, currency, target price and deadline." }, { status: 400 });
      }

      const productId = body.productId ? text(body.productId, 36) : null;
      if (productId && !/^[0-9a-f-]{36}$/i.test(productId)) {
        return NextResponse.json({ error: "Invalid product reference." }, { status: 400 });
      }

      if (productId) {
        const linkedProduct = await db.query(
          `SELECT id FROM blink_products
           WHERE id = $1 AND status = 'published'
             AND (listing_expires_at IS NULL OR listing_expires_at > NOW())`,
          [productId],
        );
        if (!linkedProduct.rows[0]) {
          return NextResponse.json({ error: "The selected product listing is not available." }, { status: 404 });
        }
      }

      const result = await db.query(
        `INSERT INTO blink_rfqs
          (buyer_company_id, buyer_id, product_id, title, requirements,
           quantity, target_currency, target_price, deadline)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [company.id, userId, productId, title, requirements, quantity, currency, targetPrice, deadline],
      );
      return NextResponse.json({ rfq: result.rows[0] }, { status: 201 });
    }

    if (action === "quote") {
      if (!company) {
        return NextResponse.json({ error: "An active supplier company is required." }, { status: 403 });
      }

      const rfqId = text(body.rfqId, 36);
      const price = Number(body.unitPrice);
      const quantity = positiveInteger(body.quantity);
      const currency = text(body.currency, 3).toUpperCase() || "USD";
      const leadTime = body.leadTimeDays === "" || body.leadTimeDays === null || body.leadTimeDays === undefined
        ? null : Number(body.leadTimeDays);
      const notes = text(body.notes, 2000);

      if (!/^[0-9a-f-]{36}$/i.test(rfqId) || !Number.isFinite(price) || price < 0 ||
          !quantity || !validCurrency(currency) ||
          (leadTime !== null && (!Number.isSafeInteger(leadTime) || leadTime < 0))) {
        return NextResponse.json({ error: "Check quotation price, currency, quantity and lead time." }, { status: 400 });
      }

      const result = await db.query(
        `INSERT INTO blink_quotations
          (rfq_id, supplier_company_id, supplier_id, unit_price, currency,
           quantity, lead_time_days, notes)
         SELECT r.id, $2, $3, $4, $5, $6, $7, $8
         FROM blink_rfqs r
         WHERE r.id = $1
           AND r.status = 'open'
           AND (r.deadline IS NULL OR r.deadline > NOW())
           AND r.buyer_company_id <> $2
         ON CONFLICT (rfq_id, supplier_company_id)
         DO UPDATE SET
           unit_price = EXCLUDED.unit_price,
           currency = EXCLUDED.currency,
           quantity = EXCLUDED.quantity,
           lead_time_days = EXCLUDED.lead_time_days,
           notes = EXCLUDED.notes,
           status = 'submitted',
           updated_at = NOW()
         RETURNING *`,
        [rfqId, company.id, userId, price, currency, quantity, leadTime, notes],
      );

      if (!result.rows[0]) {
        return NextResponse.json({ error: "RFQ is unavailable, expired, or owned by your company." }, { status: 404 });
      }
      return NextResponse.json({ quotation: result.rows[0] }, { status: 201 });
    }

    return NextResponse.json({ error: "Unknown Market action." }, { status: 400 });
  } catch (error) {
    console.error("POST /api/market:", error);
    return NextResponse.json({ error: "Market action failed." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const action = text(body.action, 32);
  const company = await activeCompany(userId);
  if (!company) {
    return NextResponse.json({ error: "An active Company Account is required." }, { status: 403 });
  }

  try {
    if (action === "closeRfq" || action === "cancelRfq") {
      if (!canManageCompany(company)) {
        return NextResponse.json({ error: "Only a company Owner/Admin can manage this RFQ." }, { status: 403 });
      }

      const rfqId = text(body.rfqId, 36);
      if (!/^[0-9a-f-]{36}$/i.test(rfqId)) {
        return NextResponse.json({ error: "Invalid RFQ reference." }, { status: 400 });
      }

      const result = await db.query(
        `UPDATE blink_rfqs
         SET status = $3, updated_at = NOW()
         WHERE id = $1 AND buyer_company_id = $2 AND status = 'open'
         RETURNING id, status`,
        [rfqId, company.id, action === "cancelRfq" ? "cancelled" : "closed"],
      );
      if (!result.rows[0]) {
        return NextResponse.json({ error: "Open RFQ not found for your company." }, { status: 404 });
      }
      return NextResponse.json({ rfq: result.rows[0] });
    }

    if (action === "respondQuote") {
      if (!canManageCompany(company)) {
        return NextResponse.json({ error: "Only a company Owner/Admin can respond to quotations." }, { status: 403 });
      }

      const quoteId = text(body.quoteId, 36);
      const decision = body.decision;
      if (!/^[0-9a-f-]{36}$/i.test(quoteId) || !["accept", "reject"].includes(decision)) {
        return NextResponse.json({ error: "Invalid quotation response." }, { status: 400 });
      }

      const client = await db.connect();
      try {
        await client.query("BEGIN");
        const quote = await client.query(
          `SELECT q.id, q.rfq_id, q.status, r.status AS rfq_status
           FROM blink_quotations q
           JOIN blink_rfqs r ON r.id = q.rfq_id
           WHERE q.id = $1 AND r.buyer_company_id = $2
           FOR UPDATE OF q, r`,
          [quoteId, company.id],
        );

        if (!quote.rows[0] || quote.rows[0].status !== "submitted" || quote.rows[0].rfq_status !== "open") {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "Submitted quotation not found for an open RFQ." }, { status: 404 });
        }

        if (decision === "accept") {
          await client.query(
            `UPDATE blink_quotations
             SET status = CASE WHEN id = $1 THEN 'accepted' ELSE 'rejected' END,
                 updated_at = NOW()
             WHERE rfq_id = $2 AND status = 'submitted'`,
            [quoteId, quote.rows[0].rfq_id],
          );
          await client.query(
            "UPDATE blink_rfqs SET status = 'closed', updated_at = NOW() WHERE id = $1",
            [quote.rows[0].rfq_id],
          );
        } else {
          await client.query(
            "UPDATE blink_quotations SET status = 'rejected', updated_at = NOW() WHERE id = $1",
            [quoteId],
          );
        }

        await client.query("COMMIT");
        return NextResponse.json({ success: true, decision });
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    }

    if (action === "withdrawQuote") {
      const quoteId = text(body.quoteId, 36);
      const result = await db.query(
        `UPDATE blink_quotations
         SET status = 'withdrawn', updated_at = NOW()
         WHERE id = $1 AND supplier_company_id = $2 AND status = 'submitted'
         RETURNING id, status`,
        [quoteId, company.id],
      );
      if (!result.rows[0]) {
        return NextResponse.json({ error: "Submitted quotation not found for your company." }, { status: 404 });
      }
      return NextResponse.json({ quotation: result.rows[0] });
    }

    if (action === "renewListing") {
      if (!canManageCompany(company)) {
        return NextResponse.json({ error: "Only a company Owner/Admin can renew product listings." }, { status: 403 });
      }

      const productId = text(body.productId, 36);
      const days = positiveInteger(body.days);
      if (!/^[0-9a-f-]{36}$/i.test(productId) || !days || days > 365) {
        return NextResponse.json({ error: "Choose a renewal period between 1 and 365 days." }, { status: 400 });
      }

      const result = await db.query(
        `UPDATE blink_products
         SET status = 'published',
             listing_expires_at = NOW() + ($3::int * INTERVAL '1 day'),
             updated_at = NOW()
         WHERE id = $1 AND company_id = $2 AND status IN ('expired', 'inactive', 'published')
         RETURNING id, status, listing_expires_at`,
        [productId, company.id, days],
      );
      if (!result.rows[0]) {
        return NextResponse.json({ error: "Product listing not found for your company." }, { status: 404 });
      }
      return NextResponse.json({ product: result.rows[0] });
    }

    return NextResponse.json({ error: "Unknown Market action." }, { status: 400 });
  } catch (error) {
    console.error("PATCH /api/market:", error);
    return NextResponse.json({ error: "Unable to update Market record." }, { status: 500 });
  }
}
