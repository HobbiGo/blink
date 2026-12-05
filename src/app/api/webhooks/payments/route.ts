import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeEqualHex(expected: string, supplied: string) {
  if (!/^[0-9a-f]{64}$/i.test(supplied)) return false;
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(supplied, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

function validUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function validMoney(value: unknown) {
  return typeof value === "string" && /^(0|[1-9]\d{0,14})(\.\d{1,2})?$/.test(value);
}
function toMinorUnits(value: string | number): bigint | null {
  const match = String(value).match(/^(0|[1-9]\d{0,14})(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  return BigInt(match[1]) * BigInt(100) + BigInt((match[2] || "").padEnd(2, "0"));
}

export async function POST(request: NextRequest) {
  if ((process.env.BLINK_PAYMENT_PROVIDER || "").trim().toLowerCase() === "manual") {
    return NextResponse.json({ error: "Automated payment webhooks are disabled for manual bank transfer mode." }, { status: 409 });
  }
  const secret = process.env.BLINK_PAYMENT_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Payment webhook is not configured." }, { status: 503 });

  const raw = await request.text();
  if (raw.length > 32000) return NextResponse.json({ error: "Webhook payload is too large." }, { status: 413 });
  const signature = request.headers.get("x-blink-payment-signature") || "";
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  if (!safeEqualHex(expected, signature)) return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });

  let body: any;
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid payload." }, { status: 400 });

  const provider = (process.env.BLINK_PAYMENT_PROVIDER || "configured_gateway").trim().slice(0, 48);
  const eventId = typeof body.eventId === "string" ? body.eventId.trim().slice(0, 180) : "";
  const status = body.status === "paid" ? "paid" : "";
  const amount = body.amount;
  const currency = typeof body.currency === "string" ? body.currency.trim().toUpperCase() : "";
  const invoiceId = body.invoiceId;
  const campaignId = body.campaignId;
  if (!eventId || !status || !validMoney(amount) || !/^[A-Z]{3}$/.test(currency) ||
      (validUuid(invoiceId) === validUuid(campaignId))) {
    return NextResponse.json({ error: "Provide eventId, status=paid, amount, currency, and exactly one valid invoiceId or campaignId." }, { status: 400 });
  }

  const payloadHash = createHash("sha256").update(raw).digest("hex");
  const client = await db.connect();
  let notification: { companyIds: string[]; entityId: string; title: string; body: string; eventType: string } | null = null;
  try {
    await client.query("BEGIN");

    if (validUuid(invoiceId)) {
      const received = await client.query(
        `INSERT INTO blink_payment_events(provider,provider_event_id,invoice_id,payload_hash,signature_verified)
         VALUES($1,$2,$3,$4,TRUE) ON CONFLICT(provider,provider_event_id) DO NOTHING RETURNING id`,
        [provider, eventId, invoiceId, payloadHash],
      );
      if (!received.rows[0]) {
        await client.query("COMMIT");
        return NextResponse.json({ success: true, duplicate: true });
      }

      const result = await client.query("SELECT * FROM blink_invoices WHERE id=$1 FOR UPDATE", [invoiceId]);
      const invoice = result.rows[0];
      if (!invoice || !["issued", "overdue"].includes(invoice.status) || !invoice.buyer_approved_at ||
          invoice.currency.trim() !== currency || toMinorUnits(invoice.total_amount) !== toMinorUnits(amount)) {
        await client.query(
          "UPDATE blink_payment_events SET processing_status='ignored',processed_at=NOW() WHERE provider=$1 AND provider_event_id=$2",
          [provider, eventId],
        );
        await client.query("COMMIT");
        return NextResponse.json({ success: true, processed: false, reason: "Invoice, amount, currency or invoice state did not match." });
      }

      const sourceReference = provider + ":" + eventId;
      const transaction = await client.query(
        `INSERT INTO blink_ledger_transactions(source_type,source_reference,currency,status)
         VALUES('invoice_payment',$1,$2,'posted') RETURNING id`,
        [sourceReference, currency],
      );
      const amountValue = amount;
      await client.query(
        `INSERT INTO blink_ledger_entries(transaction_id,company_id,invoice_id,account_code,debit_amount,credit_amount,currency,description)
         VALUES
          ($1,$2,$3,'accounts_payable',$4,0,$5,'Verified invoice payment'),
          ($1,$2,$3,'cash',0,$4,$5,'Verified invoice payment'),
          ($1,$6,$3,'cash',$4,0,$5,'Verified invoice receipt'),
          ($1,$6,$3,'accounts_receivable',0,$4,$5,'Verified invoice receipt')`,
        [transaction.rows[0].id, invoice.buyer_company_id, invoiceId, amountValue, currency, invoice.supplier_company_id],
      );
      await client.query(
        "UPDATE blink_invoices SET status='paid',paid_at=NOW(),updated_at=NOW() WHERE id=$1",
        [invoiceId],
      );
      await client.query(
        "INSERT INTO blink_invoice_events(invoice_id,changed_by,from_status,to_status,note) VALUES($1,NULL,$2,'paid','Payment confirmed by signed provider webhook.')",
        [invoiceId, invoice.status],
      );
      await client.query(
        "UPDATE blink_payment_events SET processing_status='processed',processed_at=NOW() WHERE provider=$1 AND provider_event_id=$2",
        [provider, eventId],
      );
      notification = {
        companyIds: [invoice.buyer_company_id, invoice.supplier_company_id],
        entityId: invoiceId,
        title: "Invoice payment confirmed",
        body: "Payment for invoice " + invoice.invoice_number + " was confirmed by the payment provider.",
        eventType: "finance.payment_confirmed",
      };
    } else {
      const received = await client.query(
        `INSERT INTO blink_ads_payment_events(provider,provider_event_id,campaign_id,payload_hash,signature_verified)
         VALUES($1,$2,$3,$4,TRUE) ON CONFLICT(provider,provider_event_id) DO NOTHING RETURNING id`,
        [provider, eventId, campaignId, payloadHash],
      );
      if (!received.rows[0]) {
        await client.query("COMMIT");
        return NextResponse.json({ success: true, duplicate: true });
      }
      const result = await client.query("SELECT * FROM blink_market_campaigns WHERE id=$1 FOR UPDATE", [campaignId]);
      const campaign = result.rows[0];
      if (!campaign || campaign.review_status === "rejected" || campaign.status === "cancelled" ||
          campaign.currency.trim() !== currency || toMinorUnits(campaign.budget_amount) !== toMinorUnits(amount) ||
          !["unpaid", "pending"].includes(campaign.billing_status)) {
        await client.query(
          "UPDATE blink_ads_payment_events SET processing_status='ignored',processed_at=NOW() WHERE provider=$1 AND provider_event_id=$2",
          [provider, eventId],
        );
        await client.query("COMMIT");
        return NextResponse.json({ success: true, processed: false, reason: "Campaign, amount, currency or billing state did not match." });
      }
      const nextStatus = campaign.ends_at && new Date(campaign.ends_at).getTime() <= Date.now()
        ? "completed"
        : campaign.review_status === "approved"
          ? (new Date(campaign.starts_at).getTime() <= Date.now() ? "active" : "scheduled")
          : campaign.status;
      await client.query(
        "UPDATE blink_market_campaigns SET billing_status='paid',status=$2,updated_at=NOW() WHERE id=$1",
        [campaignId, nextStatus],
      );
      const adsLedger = await client.query(
        `INSERT INTO blink_ledger_transactions(source_type,source_reference,currency,status)
         VALUES('ad_campaign_payment',$1,$2,'posted') RETURNING id`,
        [provider + ":ads:" + eventId, currency],
      );
      await client.query(
        `INSERT INTO blink_ledger_entries(transaction_id,company_id,invoice_id,account_code,debit_amount,credit_amount,currency,description)
         VALUES
          ($1,$2,NULL,'advertising_expense',$3,0,$4,'Verified Ads campaign payment'),
          ($1,$2,NULL,'cash',0,$3,$4,'Verified Ads campaign payment')`,
        [adsLedger.rows[0].id, campaign.company_id, amount, currency],
      );
      await client.query(
        "UPDATE blink_ads_payment_events SET processing_status='processed',processed_at=NOW() WHERE provider=$1 AND provider_event_id=$2",
        [provider, eventId],
      );
      notification = {
        companyIds: [campaign.company_id],
        entityId: campaignId,
        title: "Ad campaign payment confirmed",
        body: campaign.review_status === "approved"
          ? "Campaign payment is confirmed. Delivery follows its approved schedule."
          : "Campaign payment is confirmed. The campaign will not run until review is approved.",
        eventType: "ads.payment_confirmed",
      };
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("POST /api/webhooks/payments:", error);
    return NextResponse.json({ error: "Unable to process payment event." }, { status: 500 });
  } finally {
    client.release();
  }

  if (notification) {
    try {
      const members = await db.query(
        "SELECT DISTINCT user_id FROM company_members WHERE company_id=ANY($1::uuid[]) AND membership_status='active' AND role IN ('owner','admin')",
        [notification.companyIds],
      );
      await Promise.all(members.rows.map(async (member: { user_id: number }) => {
        try {
          await createNotification({
            recipientId: Number(member.user_id),
            actorId: null,
            eventType: notification!.eventType,
            title: notification!.title,
            body: notification!.body,
            actionUrl: validUuid(invoiceId) ? "/finance?invoiceId=" + invoiceId : "/ads",
            entityType: validUuid(invoiceId) ? "invoice" : "ad_campaign",
            entityId: notification!.entityId,
            idempotencyKey: "payment-confirmed:" + provider + ":" + eventId + ":" + member.user_id,
          });
        } catch (error) { console.error("Payment notification:", error); }
      }));
    } catch (error) { console.error("Payment notification lookup:", error); }
  }

  return NextResponse.json({ success: true, processed: true });
}
