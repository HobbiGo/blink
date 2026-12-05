import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function currentUserId() {
  const session = await auth();
  const id = Number(session?.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function clean(value: unknown, max = 1000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function reviewerIds() {
  return new Set((process.env.BLINK_FINANCE_REVIEWER_USER_IDS || "")
    .split(",").map((value) => Number(value.trim()))
    .filter((value) => Number.isSafeInteger(value) && value > 0));
}

async function activeCompany(userId: number) {
  const result = await db.query(
    `SELECT c.id, c.company_name, cm.role
     FROM user_account_settings s
     JOIN companies c ON c.id=s.active_company_id
     JOIN company_members cm ON cm.company_id=c.id AND cm.user_id=s.user_id AND cm.membership_status='active'
     WHERE s.user_id=$1 AND s.active_account_type='company' AND c.status='active'
     LIMIT 1`,
    [userId],
  );
  return result.rows[0] || null;
}

function bankInstructions() {
  const bankName = clean(process.env.BLINK_MANUAL_BANK_NAME, 100);
  const accountName = clean(process.env.BLINK_MANUAL_BANK_ACCOUNT_NAME, 120);
  const accountNumber = clean(process.env.BLINK_MANUAL_BANK_ACCOUNT_NUMBER, 80);
  return bankName && accountName && accountNumber
    ? { bankName, accountName, accountNumber, currency: process.env.BLINK_MANUAL_BANK_CURRENCY || "IDR" }
    : null;
}

export async function GET() {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  try {
    if (reviewerIds().has(userId)) {
      const [invoiceQueue,adsQueue] = await Promise.all([
        db.query(
          `SELECT p.*, i.invoice_number, i.currency, i.total_amount,
                  bc.company_name AS payer_company, sc.company_name AS supplier_company,
                  COALESCE(u.name, 'BLINK Member') AS submitted_by_name,
                  'invoice' AS record_type
           FROM blink_manual_payments p
           JOIN blink_invoices i ON i.id=p.invoice_id
           JOIN companies bc ON bc.id=p.payer_company_id
           JOIN companies sc ON sc.id=i.supplier_company_id
           LEFT JOIN users u ON u.id=p.submitted_by
           WHERE p.status='pending'
           ORDER BY p.created_at ASC LIMIT 100`,
        ),
        db.query(
          `SELECT p.*, c.name AS invoice_number, c.currency, c.budget_amount AS total_amount,
                  co.company_name AS payer_company, 'BLIN9 Ads' AS supplier_company,
                  COALESCE(u.name, 'BLINK Member') AS submitted_by_name,
                  'ad_campaign' AS record_type
           FROM blink_manual_ads_payments p
           JOIN blink_market_campaigns c ON c.id=p.campaign_id
           JOIN companies co ON co.id=p.payer_company_id
           LEFT JOIN users u ON u.id=p.submitted_by
           WHERE p.status='pending'
           ORDER BY p.created_at ASC LIMIT 100`,
        ),
      ]);
      const reviewQueue = [...invoiceQueue.rows,...adsQueue.rows]
        .sort((a,b)=>new Date(a.created_at).getTime()-new Date(b.created_at).getTime()).slice(0,100);
      return NextResponse.json({ reviewQueue, reviewer: true });
    }

    const company = await activeCompany(userId);
    if (!company) return NextResponse.json({ error: "Switch to an active Company Account to use manual payments." }, { status: 403 });
    const [invoicePayments,adsPayments] = await Promise.all([
      db.query(
        `SELECT p.*, i.invoice_number, i.currency, i.total_amount, 'invoice' AS record_type
         FROM blink_manual_payments p
         JOIN blink_invoices i ON i.id=p.invoice_id
         WHERE p.payer_company_id=$1 OR i.supplier_company_id=$1
         ORDER BY p.created_at DESC LIMIT 100`,
        [company.id],
      ),
      db.query(
        `SELECT p.*, c.name AS invoice_number, c.currency, c.budget_amount AS total_amount, 'ad_campaign' AS record_type
         FROM blink_manual_ads_payments p
         JOIN blink_market_campaigns c ON c.id=p.campaign_id
         WHERE p.payer_company_id=$1 OR c.company_id=$1
         ORDER BY p.created_at DESC LIMIT 100`,
        [company.id],
      ),
    ]);
    const payments = [...invoicePayments.rows,...adsPayments.rows]
      .sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()).slice(0,100);
    return NextResponse.json({ payments, bankInstructions: bankInstructions() });
  } catch (error) {
    console.error("GET /api/finance/manual-payments:", error);
    return NextResponse.json({ error: "Unable to load manual payments." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const invoiceId = clean(body?.invoiceId, 36);
  const campaignId = clean(body?.campaignId, 36);
  const hasInvoice = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(invoiceId);
  const hasCampaign = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(campaignId);
  const transferReference = clean(body?.transferReference, 160);
  const payerNote = clean(body?.payerNote, 1000);
  if (hasInvoice === hasCampaign || transferReference.length < 4) {
    return NextResponse.json({ error: "Provide exactly one valid invoice ID or campaign ID and a bank transfer reference (at least 4 characters)." }, { status: 400 });
  }

  const company = await activeCompany(userId);
  if (!company) return NextResponse.json({ error: "Switch to an active Company Account to submit a payment." }, { status: 403 });

  if (hasCampaign) {
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      const found = await client.query(
        "SELECT * FROM blink_market_campaigns WHERE id=$1 AND company_id=$2 FOR UPDATE",
        [campaignId,company.id],
      );
      const campaign = found.rows[0];
      if (!campaign || campaign.status === "cancelled" || campaign.review_status === "rejected" ||
          !["unpaid","pending"].includes(campaign.billing_status)) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "This campaign is not eligible for a manual payment submission." }, { status: 409 });
      }
      const prior = await client.query(
        "SELECT id,status FROM blink_manual_ads_payments WHERE campaign_id=$1 ORDER BY created_at DESC LIMIT 1",
        [campaignId],
      );
      if (prior.rows[0]?.status === "pending" || prior.rows[0]?.status === "verified") {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "A payment submission already exists for this campaign.", payment: prior.rows[0] }, { status: 409 });
      }
      const inserted = await client.query(
        `INSERT INTO blink_manual_ads_payments(campaign_id,payer_company_id,submitted_by,transfer_reference,payer_note)
         VALUES($1,$2,$3,$4,$5) RETURNING *`,
        [campaignId,company.id,userId,transferReference,payerNote||null],
      );
      await client.query(
        "UPDATE blink_market_campaigns SET billing_status='pending',updated_at=NOW() WHERE id=$1",
        [campaignId],
      );
      await client.query("COMMIT");
      return NextResponse.json({ success:true,payment:inserted.rows[0],message:"Ad campaign transfer reference submitted. The campaign remains undisplayed until review approval and payment verification." },{status:201});
    } catch (error) {
      await client.query("ROLLBACK").catch(()=>undefined);
      console.error("POST manual Ads payment:",error);
      return NextResponse.json({error:"Unable to submit Ads campaign payment."},{status:500});
    } finally {
      client.release();
    }
  }

  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query(
      "SELECT * FROM blink_invoices WHERE id=$1 AND buyer_company_id=$2 FOR UPDATE",
      [invoiceId, company.id],
    );
    const invoice = found.rows[0];
    if (!invoice || !["issued", "overdue"].includes(invoice.status) || !invoice.buyer_approved_at) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Only a buyer-approved issued invoice can receive a manual payment submission." }, { status: 409 });
    }
    const prior = await client.query(
      "SELECT id,status FROM blink_manual_payments WHERE invoice_id=$1 ORDER BY created_at DESC LIMIT 1",
      [invoiceId],
    );
    if (prior.rows[0]?.status === "pending" || prior.rows[0]?.status === "verified") {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "A payment submission already exists for this invoice.", payment: prior.rows[0] }, { status: 409 });
    }
    const inserted = await client.query(
      `INSERT INTO blink_manual_payments(invoice_id,payer_company_id,submitted_by,transfer_reference,payer_note)
       VALUES($1,$2,$3,$4,$5) RETURNING *`,
      [invoiceId, company.id, userId, transferReference, payerNote || null],
    );
    await client.query(
      "INSERT INTO blink_invoice_events(invoice_id,changed_by,from_status,to_status,note) VALUES($1,$2,$3,$3,$4)",
      [invoiceId, userId, invoice.status, "Buyer submitted manual bank transfer reference for verification."],
    );
    await client.query("COMMIT");
    return NextResponse.json({ success: true, payment: inserted.rows[0], message: "Transfer reference submitted. The payment remains pending until a BLINK reviewer verifies the bank receipt." }, { status: 201 });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("POST /api/finance/manual-payments:", error);
    return NextResponse.json({ error: "Unable to submit manual payment." }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function PATCH(request: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!reviewerIds().has(userId)) return NextResponse.json({ error: "Only an authorized BLINK Finance reviewer can verify manual payments." }, { status: 403 });
  const body = await request.json().catch(() => null);
  const paymentId = clean(body?.paymentId, 36);
  const recordType = clean(body?.recordType, 24) || "invoice";
  const action = clean(body?.action, 16);
  const reviewerNote = clean(body?.reviewerNote, 1000);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(paymentId) ||
      !["invoice","ad_campaign"].includes(recordType) || !["verify", "reject"].includes(action)) {
    return NextResponse.json({ error: "Invalid manual payment review action." }, { status: 400 });
  }

  if (recordType === "ad_campaign") {
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query("SELECT * FROM blink_manual_ads_payments WHERE id=$1 FOR UPDATE",[paymentId]);
      const payment = result.rows[0];
      if (!payment || payment.status !== "pending") {
        await client.query("ROLLBACK");
        return NextResponse.json({error:"Pending Ads payment submission not found."},{status:404});
      }
      const campaignResult = await client.query("SELECT * FROM blink_market_campaigns WHERE id=$1 FOR UPDATE",[payment.campaign_id]);
      const campaign = campaignResult.rows[0];
      if (!campaign || campaign.status === "cancelled" || campaign.review_status === "rejected" ||
          !["unpaid","pending"].includes(campaign.billing_status)) {
        await client.query("ROLLBACK");
        return NextResponse.json({error:"Campaign is no longer eligible for payment verification."},{status:409});
      }
      if (action === "verify") {
        const reference = "manual-bank-transfer-ad:" + payment.id;
        const transaction = await client.query(
          `INSERT INTO blink_ledger_transactions(source_type,source_reference,currency,status)
           VALUES('ad_campaign_payment',$1,$2,'posted') RETURNING id`,
          [reference,campaign.currency],
        );
        await client.query(
          `INSERT INTO blink_ledger_entries(transaction_id,company_id,invoice_id,account_code,debit_amount,credit_amount,currency,description)
           VALUES
            ($1,$2,NULL,'advertising_expense',$3,0,$4,'Manually verified Ads campaign payment'),
            ($1,$2,NULL,'cash',0,$3,$4,'Manually verified Ads campaign payment')`,
          [transaction.rows[0].id,campaign.company_id,campaign.budget_amount,campaign.currency],
        );
        const nextStatus = campaign.ends_at && new Date(campaign.ends_at).getTime() <= Date.now()
          ? "completed"
          : campaign.review_status === "approved"
            ? (new Date(campaign.starts_at).getTime() <= Date.now() ? "active" : "scheduled")
            : campaign.status;
        await client.query(
          "UPDATE blink_market_campaigns SET billing_status='paid',status=$2,updated_at=NOW() WHERE id=$1",
          [campaign.id,nextStatus],
        );
      } else if (!reviewerNote) {
        await client.query("ROLLBACK");
        return NextResponse.json({error:"Add a reason when rejecting an Ads payment submission."},{status:400});
      }
      const updated = await client.query(
        "UPDATE blink_manual_ads_payments SET status=$2,reviewed_by=$3,reviewed_at=NOW(),reviewer_note=$4,updated_at=NOW() WHERE id=$1 RETURNING *",
        [paymentId,action==="verify"?"verified":"rejected",userId,reviewerNote||null],
      );
      if(action==="reject") {
        await client.query(
          "UPDATE blink_market_campaigns SET billing_status='unpaid',updated_at=NOW() WHERE id=$1 AND billing_status='pending'",
          [campaign.id],
        );
      }
      await client.query("COMMIT");
      return NextResponse.json({success:true,payment:updated.rows[0],campaignBillingStatus:action==="verify"?"paid":"unpaid"});
    } catch (error) {
      await client.query("ROLLBACK").catch(()=>undefined);
      console.error("PATCH manual Ads payment:",error);
      return NextResponse.json({error:"Unable to review Ads campaign payment."},{status:500});
    } finally {
      client.release();
    }
  }

  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query("SELECT * FROM blink_manual_payments WHERE id=$1 FOR UPDATE", [paymentId]);
    const payment = result.rows[0];
    if (!payment || payment.status !== "pending") {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Pending payment submission not found." }, { status: 404 });
    }
    const invoiceResult = await client.query("SELECT * FROM blink_invoices WHERE id=$1 FOR UPDATE", [payment.invoice_id]);
    const invoice = invoiceResult.rows[0];
    if (!invoice || !["issued", "overdue"].includes(invoice.status) || !invoice.buyer_approved_at) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Invoice is no longer eligible for payment verification." }, { status: 409 });
    }

    if (action === "verify") {
      const reference = "manual-bank-transfer:" + payment.id;
      const transaction = await client.query(
        `INSERT INTO blink_ledger_transactions(source_type,source_reference,currency,status)
         VALUES('invoice_payment',$1,$2,'posted') RETURNING id`,
        [reference, invoice.currency],
      );
      await client.query(
        `INSERT INTO blink_ledger_entries(transaction_id,company_id,invoice_id,account_code,debit_amount,credit_amount,currency,description)
         VALUES
          ($1,$2,$3,'accounts_payable',$4,0,$5,'Manually verified bank transfer'),
          ($1,$2,$3,'cash',0,$4,$5,'Manually verified bank transfer'),
          ($1,$6,$3,'cash',$4,0,$5,'Manually verified bank receipt'),
          ($1,$6,$3,'accounts_receivable',0,$4,$5,'Manually verified bank receipt')`,
        [transaction.rows[0].id, invoice.buyer_company_id, invoice.id, invoice.total_amount, invoice.currency, invoice.supplier_company_id],
      );
      await client.query("UPDATE blink_invoices SET status='paid',paid_at=NOW(),updated_at=NOW() WHERE id=$1", [invoice.id]);
      await client.query(
        "INSERT INTO blink_invoice_events(invoice_id,changed_by,from_status,to_status,note) VALUES($1,$2,$3,'paid',$4)",
        [invoice.id, userId, invoice.status, "Manual bank transfer verified by authorized BLINK reviewer."],
      );
    } else {
      if (!reviewerNote) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Add a reason when rejecting a payment submission." }, { status: 400 });
      }
      await client.query(
        "INSERT INTO blink_invoice_events(invoice_id,changed_by,from_status,to_status,note) VALUES($1,$2,$3,$3,$4)",
        [invoice.id, userId, invoice.status, "Manual payment rejected: " + reviewerNote],
      );
    }

    const updated = await client.query(
      "UPDATE blink_manual_payments SET status=$2,reviewed_by=$3,reviewed_at=NOW(),reviewer_note=$4,updated_at=NOW() WHERE id=$1 RETURNING *",
      [paymentId, action === "verify" ? "verified" : "rejected", userId, reviewerNote || null],
    );
    await client.query("COMMIT");
    return NextResponse.json({ success: true, payment: updated.rows[0], invoiceStatus: action === "verify" ? "paid" : invoice.status });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("PATCH /api/finance/manual-payments:", error);
    return NextResponse.json({ error: "Unable to review manual payment." }, { status: 500 });
  } finally {
    client.release();
  }
}
