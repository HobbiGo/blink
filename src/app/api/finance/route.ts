import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function currentUserId() {
  const session=await auth();
  const id=Number(session?.user?.id);
  return Number.isSafeInteger(id)&&id>0?id:null;
}

function clean(value:unknown,max=2000) {
  return typeof value==="string"?value.trim().slice(0,max):"";
}

function isUuid(value:string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function activeCompany(userId:number) {
  const result=await db.query(
    `SELECT c.id,c.company_name,cm.role
     FROM user_account_settings s
     JOIN companies c ON c.id=s.active_company_id
     JOIN company_members cm ON cm.company_id=c.id AND cm.user_id=s.user_id AND cm.membership_status='active'
     WHERE s.user_id=$1 AND s.active_account_type='company' AND c.status='active'
     LIMIT 1`,
    [userId],
  );
  return result.rows[0]||null;
}

function canManage(company:{role:string}|null) {
  return Boolean(company&&["owner","admin"].includes(company.role));
}

async function notifySupplier(companyId:string,actorId:number,invoiceId:string,invoiceNumber:string,reason:string) {
  try {
    const recipients=await db.query(
      "SELECT user_id FROM company_members WHERE company_id=$1 AND membership_status='active' AND role IN ('owner','admin') AND user_id<>$2",
      [companyId,actorId],
    );
    await Promise.all(recipients.rows.map(async (row:any)=>{
      try {
        await createNotification({
          recipientId:row.user_id,actorId,eventType:"finance.invoice_disputed",
          title:"Invoice disputed",
          body:"The buyer disputed invoice "+invoiceNumber+": "+reason.slice(0,180),
          actionUrl:"/finance?invoiceId="+invoiceId,
          entityType:"invoice",entityId:invoiceId,
          idempotencyKey:"finance-invoice-disputed:"+invoiceId+":"+row.user_id,
        });
      } catch(error) { console.error("Invoice dispute notification:",error); }
    }));
  } catch(error) { console.error("Invoice dispute notification lookup:",error); }
}

async function notifyBuyer(companyId:string,actorId:number,invoiceId:string,invoiceNumber:string) {
  try {
    const recipients=await db.query(
      "SELECT user_id FROM company_members WHERE company_id=$1 AND membership_status='active' AND role IN ('owner','admin') AND user_id<>$2",
      [companyId,actorId],
    );
    await Promise.all(recipients.rows.map(async (row:any)=>{
      try {
        await createNotification({
          recipientId:row.user_id,actorId,eventType:"finance.invoice_issued",
          title:"New invoice issued",
          body:"Invoice "+invoiceNumber+" is ready for review.",
          actionUrl:"/finance?invoiceId="+invoiceId,
          entityType:"invoice",entityId:invoiceId,
          idempotencyKey:"finance-invoice-issued:"+invoiceId+":"+row.user_id,
        });
      } catch(error) { console.error("Invoice notification:",error); }
    }));
  } catch(error) { console.error("Invoice notification lookup:",error); }
}

export async function GET(request:NextRequest) {
  const userId=await currentUserId();
  if(!userId)return NextResponse.json({error:"Authentication required."},{status:401});

  try {
    const company=await activeCompany(userId);
    if(!company)return NextResponse.json({error:"Switch to an active Company Account to use Finance."},{status:403});

    await db.query(
      `WITH changed AS (
         UPDATE blink_invoices
         SET status='overdue',updated_at=NOW()
         WHERE status='issued' AND due_at<NOW()
           AND (buyer_company_id=$1 OR supplier_company_id=$1)
         RETURNING id
       )
       INSERT INTO blink_invoice_events(invoice_id,changed_by,from_status,to_status,note)
       SELECT id,NULL,'issued','overdue','Invoice due date passed.'
       FROM changed`,
      [company.id],
    );

    const invoiceId=clean(request.nextUrl.searchParams.get("invoiceId"),36);
    if(invoiceId) {
      if(!isUuid(invoiceId))return NextResponse.json({error:"Invalid invoice ID."},{status:400});
      const invoice=await db.query(
        `SELECT i.*,bc.company_name AS buyer_company,sc.company_name AS supplier_company,
                CASE WHEN i.buyer_company_id=$2 THEN 'buyer' ELSE 'supplier' END AS viewer_side
         FROM blink_invoices i
         JOIN companies bc ON bc.id=i.buyer_company_id
         JOIN companies sc ON sc.id=i.supplier_company_id
         WHERE i.id=$1 AND (i.buyer_company_id=$2 OR i.supplier_company_id=$2)
         LIMIT 1`,
        [invoiceId,company.id],
      );
      if(!invoice.rows[0])return NextResponse.json({error:"Invoice not found or access denied."},{status:404});
      const [items,events]=await Promise.all([
        db.query("SELECT * FROM blink_invoice_items WHERE invoice_id=$1 ORDER BY created_at ASC",[invoiceId]),
        db.query(
          `SELECT e.*,COALESCE(u.name,'BLINK Member') AS changed_by_name
           FROM blink_invoice_events e
           LEFT JOIN users u ON u.id=e.changed_by
           WHERE e.invoice_id=$1 ORDER BY e.created_at ASC`,
          [invoiceId],
        ),
      ]);
      return NextResponse.json({invoice:invoice.rows[0],items:items.rows,events:events.rows,role:company.role});
    }

    const view=clean(request.nextUrl.searchParams.get("view"),24);
    if(view==="orders-to-invoice") {
      if(!canManage(company))return NextResponse.json({orders:[]});
      const orders=await db.query(
        `SELECT o.id,o.status,o.currency,o.total_amount,o.updated_at,bc.company_name AS buyer_company,
                (SELECT COUNT(*)::int FROM blink_purchase_order_items p WHERE p.order_id=o.id) AS item_count
         FROM blink_purchase_orders o
         JOIN companies bc ON bc.id=o.buyer_company_id
         WHERE o.supplier_company_id=$1
           AND o.status IN ('confirmed','in_fulfillment','shipped','delivered','completed')
           AND NOT EXISTS (SELECT 1 FROM blink_invoices i WHERE i.purchase_order_id=o.id)
         ORDER BY o.updated_at DESC LIMIT 100`,
        [company.id],
      );
      return NextResponse.json({orders:orders.rows,role:company.role});
    }

    if(view==="logistics-costs") {
      const costs=await db.query(
        `SELECT c.id,c.shipment_id,c.charge_type,c.payee_name,c.amount,c.currency,c.payment_status,
                c.source,c.external_reference,c.created_at,c.paid_at,
                s.tracking_number,s.carrier,s.status AS shipment_status,s.order_id,
                payer.company_name AS payer_company,
                CASE WHEN c.payer_company_id=$1 THEN 'payer' ELSE 'counterparty' END AS viewer_side
         FROM blink_shipment_charges c
         JOIN blink_shipments s ON s.id=c.shipment_id
         JOIN blink_purchase_orders o ON o.id=s.order_id
         JOIN companies payer ON payer.id=c.payer_company_id
         WHERE c.payer_company_id=$1 OR c.counterparty_company_id=$1
         ORDER BY c.created_at DESC LIMIT 200`,
        [company.id],
      );
      return NextResponse.json({costs:costs.rows,role:company.role});
    }

    if(view==="ledger") {
      const [entries,receivables,payables]=await Promise.all([
        db.query(
          `SELECT e.*,t.source_type,t.source_reference,t.status AS transaction_status
           FROM blink_ledger_entries e
           JOIN blink_ledger_transactions t ON t.id=e.transaction_id
           WHERE e.company_id=$1 ORDER BY e.created_at DESC LIMIT 200`,
          [company.id],
        ),
        db.query(
          "SELECT COALESCE(SUM(total_amount),0)::numeric(18,2) AS total FROM blink_invoices WHERE supplier_company_id=$1 AND status IN ('issued','overdue')",
          [company.id],
        ),
        db.query(
          "SELECT COALESCE(SUM(total_amount),0)::numeric(18,2) AS total FROM blink_invoices WHERE buyer_company_id=$1 AND status IN ('issued','overdue')",
          [company.id],
        ),
      ]);
      return NextResponse.json({
        entries:entries.rows,
        outstandingReceivables:receivables.rows[0]?.total||"0",
        outstandingPayables:payables.rows[0]?.total||"0",
        ledgerPostingEnabled:Boolean(process.env.BLINK_PAYMENT_WEBHOOK_SECRET),
        paymentWebhookConfigured:Boolean(process.env.BLINK_PAYMENT_WEBHOOK_SECRET),
      });
    }

    const invoices=await db.query(
      `SELECT i.id,i.invoice_number,i.status,i.currency,i.subtotal,i.tax_amount,i.total_amount,
              i.due_at,i.created_at,i.issued_at,i.buyer_approved_at,bc.company_name AS buyer_company,sc.company_name AS supplier_company,
              CASE WHEN i.buyer_company_id=$1 THEN 'buyer' ELSE 'supplier' END AS viewer_side
       FROM blink_invoices i
       JOIN companies bc ON bc.id=i.buyer_company_id
       JOIN companies sc ON sc.id=i.supplier_company_id
       WHERE i.buyer_company_id=$1 OR i.supplier_company_id=$1
       ORDER BY i.updated_at DESC LIMIT 100`,
      [company.id],
    );
    return NextResponse.json({invoices:invoices.rows,role:company.role});
  } catch(error) {
    console.error("GET /api/finance:",error);
    return NextResponse.json({error:"Unable to load Finance."},{status:500});
  }
}

export async function POST(request:NextRequest) {
  const userId=await currentUserId();
  if(!userId)return NextResponse.json({error:"Authentication required."},{status:401});
  const body=await request.json().catch(()=>null);
  if(!body||typeof body!=="object"||Array.isArray(body))return NextResponse.json({error:"Invalid request body."},{status:400});
  if(clean(body.action,24)!=="createInvoice")return NextResponse.json({error:"Unknown Finance action."},{status:400});

  try {
    const company=await activeCompany(userId);
    if(!canManage(company))return NextResponse.json({error:"Only a supplier company Owner/Admin can create invoices."},{status:403});
    const orderId=clean(body.orderId,36);
    const taxAmount=body.taxAmount===""||body.taxAmount===undefined?0:Number(body.taxAmount);
    const terms=clean(body.terms,3000);
    const dueAt=body.dueAt?new Date(body.dueAt):new Date(Date.now()+30*24*60*60*1000);
    if(!isUuid(orderId)||!Number.isFinite(taxAmount)||taxAmount<0||Number.isNaN(dueAt.getTime())||dueAt.getTime()<=Date.now()) {
      return NextResponse.json({error:"Enter a valid order, tax amount, and future due date."},{status:400});
    }

    const client=await db.connect();
    let invoice:any=null;
    try {
      await client.query("BEGIN");
      const order=await client.query(
        "SELECT * FROM blink_purchase_orders WHERE id=$1 AND supplier_company_id=$2 FOR UPDATE",
        [orderId,company!.id],
      );
      const row=order.rows[0];
      if(!row||!["confirmed","in_fulfillment","shipped","delivered","completed"].includes(row.status)) {
        await client.query("ROLLBACK");
        return NextResponse.json({error:"Only a confirmed purchase order can be invoiced."},{status:409});
      }
      const existing=await client.query("SELECT id FROM blink_invoices WHERE purchase_order_id=$1",[orderId]);
      if(existing.rows[0]) {
        await client.query("ROLLBACK");
        return NextResponse.json({error:"An invoice already exists for this purchase order.",invoiceId:existing.rows[0].id},{status:409});
      }
      const invoiceNumber="BLK-"+new Date().toISOString().slice(0,10).replace(/-/g,"")+"-"+randomUUID().slice(0,8).toUpperCase();
      const created=await client.query(
        `INSERT INTO blink_invoices
          (invoice_number,purchase_order_id,buyer_company_id,supplier_company_id,issued_by,currency,subtotal,tax_amount,total_amount,due_at,status,terms)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,($7::numeric+$8::numeric),$9,'draft',$10)
         RETURNING *`,
        [invoiceNumber,orderId,row.buyer_company_id,row.supplier_company_id,userId,row.currency,row.total_amount,taxAmount,dueAt,terms],
      );
      invoice=created.rows[0];
      await client.query(
        `INSERT INTO blink_invoice_items(invoice_id,product_id,description,quantity,unit_price,currency,line_total)
         SELECT $1,product_id,description,quantity,unit_price,currency,line_total
         FROM blink_purchase_order_items WHERE order_id=$2`,
        [invoice.id,orderId],
      );
      await client.query(
        "INSERT INTO blink_invoice_events(invoice_id,changed_by,from_status,to_status,note) VALUES($1,$2,NULL,'draft','Invoice created from purchase order.')",
        [invoice.id,userId],
      );
      await client.query("COMMIT");
    } catch(error) {
      await client.query("ROLLBACK").catch(()=>undefined);
      throw error;
    } finally {
      client.release();
    }
    return NextResponse.json({invoice,notice:"Invoice draft created. It has not been issued and no payment has been collected."},{status:201});
  } catch(error) {
    console.error("POST /api/finance:",error);
    return NextResponse.json({error:"Unable to create invoice."},{status:500});
  }
}

export async function PATCH(request:NextRequest) {
  const userId=await currentUserId();
  if(!userId)return NextResponse.json({error:"Authentication required."},{status:401});
  const body=await request.json().catch(()=>null);
  if(!body||typeof body!=="object"||Array.isArray(body))return NextResponse.json({error:"Invalid request body."},{status:400});
  const invoiceId=clean(body.invoiceId,36);
  const action=clean(body.action,24);
  const disputeReason=clean(body.reason,1000);
  if(!isUuid(invoiceId)||!["issueInvoice","voidInvoice","disputeInvoice","approveInvoice"].includes(action))return NextResponse.json({error:"Invalid invoice action."},{status:400});
  if(action==="disputeInvoice"&&disputeReason.length<8)return NextResponse.json({error:"Please explain the invoice dispute (at least 8 characters)."}, {status:400});

  try {
    const company=await activeCompany(userId);
    if(!canManage(company))return NextResponse.json({error:"Only a company Owner/Admin can manage invoices."},{status:403});

    const client=await db.connect();
    let updatedInvoice:any=null;
    let buyerCompanyId:string|null=null;
    let supplierCompanyId:string|null=null;
    let invoiceNumber="";
    try {
      await client.query("BEGIN");
      const result=await client.query(
        action==="disputeInvoice"||action==="approveInvoice"
          ? "SELECT * FROM blink_invoices WHERE id=$1 AND buyer_company_id=$2 FOR UPDATE"
          : "SELECT * FROM blink_invoices WHERE id=$1 AND supplier_company_id=$2 FOR UPDATE",
        [invoiceId,company!.id],
      );
      const invoice=result.rows[0];
      if(!invoice) {
        await client.query("ROLLBACK");
        return NextResponse.json({error:"Invoice not found for your company."},{status:404});
      }

      let nextStatus:string;
      let note:string;
      if(action==="issueInvoice") {
        if(invoice.status!=="draft") {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"Only a draft invoice can be issued."},{status:409});
        }
        nextStatus="issued";
        note="Supplier issued the invoice to the buyer.";
      } else if(action==="approveInvoice") {
        if(!["issued","overdue"].includes(invoice.status)||invoice.buyer_approved_at) {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"Only an unapproved issued invoice can be approved by the buyer."},{status:409});
        }
        nextStatus=invoice.status;
        note="Buyer approved the invoice for payment review.";
      } else if(action==="disputeInvoice") {
        if(!["issued","overdue"].includes(invoice.status)) {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"Only an issued or overdue invoice can be disputed."},{status:409});
        }
        nextStatus="disputed";
        note="Buyer dispute: "+disputeReason;
      } else {
        if(!["draft","issued","overdue","disputed"].includes(invoice.status)) {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"This invoice can no longer be voided."},{status:409});
        }
        nextStatus="void";
        note="Supplier voided the invoice.";
      }

      const updated=action==="approveInvoice"
        ? await client.query("UPDATE blink_invoices SET buyer_approved_at=NOW(),buyer_approved_by=$2,updated_at=NOW() WHERE id=$1 RETURNING *",[invoiceId,userId])
        : await client.query(`UPDATE blink_invoices SET status=$2,issued_at=CASE WHEN $2='issued' THEN NOW() ELSE issued_at END,updated_at=NOW() WHERE id=$1 RETURNING *`,[invoiceId,nextStatus]);
      await client.query(
        "INSERT INTO blink_invoice_events(invoice_id,changed_by,from_status,to_status,note) VALUES($1,$2,$3,$4,$5)",
        [invoiceId,userId,invoice.status,nextStatus,note],
      );
      updatedInvoice=updated.rows[0];
      buyerCompanyId=invoice.buyer_company_id;
      supplierCompanyId=invoice.supplier_company_id;
      invoiceNumber=invoice.invoice_number;
      await client.query("COMMIT");
    } catch(error) {
      await client.query("ROLLBACK").catch(()=>undefined);
      throw error;
    } finally {
      client.release();
    }

    if(action==="issueInvoice"&&buyerCompanyId)await notifyBuyer(buyerCompanyId,userId,invoiceId,invoiceNumber);
    if(action==="disputeInvoice"&&supplierCompanyId)await notifySupplier(supplierCompanyId,userId,invoiceId,invoiceNumber,disputeReason);
    if(action==="approveInvoice"&&supplierCompanyId) {
      try {
        const recipients=await db.query("SELECT user_id FROM company_members WHERE company_id=$1 AND membership_status='active' AND role IN ('owner','admin')",[supplierCompanyId]);
        await Promise.all(recipients.rows.map((row:any)=>createNotification({
          recipientId:row.user_id,actorId:userId,eventType:"finance.invoice_approved",
          title:"Invoice approved by buyer",body:"Invoice "+invoiceNumber+" was approved for payment review.",
          actionUrl:"/finance?invoiceId="+invoiceId,entityType:"invoice",entityId:invoiceId,
          idempotencyKey:"finance-invoice-approved:"+invoiceId+":"+row.user_id,
        }).catch(error=>console.error("Invoice approval notification:",error))));
      } catch(error) { console.error("Invoice approval notification lookup:",error); }
    }
    return NextResponse.json({success:true,invoice:updatedInvoice});
  } catch(error) {
    console.error("PATCH /api/finance:",error);
    return NextResponse.json({error:"Unable to update invoice."},{status:500});
  }
}
