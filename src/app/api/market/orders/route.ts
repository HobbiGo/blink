import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function currentUserId() {
  const session = await auth();
  const id = Number(session?.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function clean(value: unknown,max=1000) {
  return typeof value === "string" ? value.trim().slice(0,max) : "";
}

function isUuid(value: string) {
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

async function notifyCompany(companyId:string,actorId:number,eventType:string,title:string,body:string,orderId:string) {
  try {
    const recipients=await db.query(
      "SELECT user_id FROM company_members WHERE company_id=$1 AND membership_status='active' AND role IN ('owner','admin') AND user_id<>$2",
      [companyId,actorId],
    );
    await Promise.all(recipients.rows.map(async (row:any)=>{
      try {
        await createNotification({
          recipientId:row.user_id,actorId,eventType,title,body,
          actionUrl:"/market?view=orders&orderId="+orderId,
          entityType:"purchase_order",entityId:orderId,
          idempotencyKey:"market-order:"+orderId+":"+eventType+":"+row.user_id,
        });
      } catch(error) { console.error("Market order notification:",error); }
    }));
  } catch(error) { console.error("Market order notification lookup:",error); }
}

export async function GET(request:NextRequest) {
  const userId=await currentUserId();
  if(!userId)return NextResponse.json({error:"Authentication required."},{status:401});

  try {
    const company=await activeCompany(userId);
    if(!company)return NextResponse.json({error:"Switch to an active Company Account to view orders."},{status:403});
    const orderId=clean(request.nextUrl.searchParams.get("orderId"),36);

    if(orderId) {
      if(!isUuid(orderId))return NextResponse.json({error:"Invalid order ID."},{status:400});
      const order=await db.query(
        `SELECT o.*,bc.company_name AS buyer_company,sc.company_name AS supplier_company,
                CASE WHEN o.buyer_company_id=$2 THEN 'buyer' ELSE 'supplier' END AS viewer_side
         FROM blink_purchase_orders o
         JOIN companies bc ON bc.id=o.buyer_company_id
         JOIN companies sc ON sc.id=o.supplier_company_id
         WHERE o.id=$1 AND (o.buyer_company_id=$2 OR o.supplier_company_id=$2)
         LIMIT 1`,
        [orderId,company.id],
      );
      if(!order.rows[0])return NextResponse.json({error:"Order not found or access denied."},{status:404});
      const [items,history]=await Promise.all([
        db.query("SELECT * FROM blink_purchase_order_items WHERE order_id=$1 ORDER BY created_at ASC",[orderId]),
        db.query(
          `SELECT h.*,COALESCE(u.name,'BLINK Member') AS changed_by_name
           FROM blink_order_status_history h
           LEFT JOIN users u ON u.id=h.changed_by
           WHERE h.order_id=$1 ORDER BY h.created_at ASC`,
          [orderId],
        ),
      ]);
      return NextResponse.json({order:order.rows[0],items:items.rows,history:history.rows,role:company.role});
    }

    const view=clean(request.nextUrl.searchParams.get("view"),24);
    const where=view==="buyer"?"o.buyer_company_id=$1":view==="supplier"?"o.supplier_company_id=$1":"(o.buyer_company_id=$1 OR o.supplier_company_id=$1)";
    const result=await db.query(
      `SELECT o.id,o.status,o.currency,o.total_amount,o.expected_delivery_at,o.created_at,o.updated_at,
              o.buyer_company_id,o.supplier_company_id,
              bc.company_name AS buyer_company,sc.company_name AS supplier_company,
              CASE WHEN o.buyer_company_id=$1 THEN 'buyer' ELSE 'supplier' END AS viewer_side,
              (SELECT COUNT(*)::int FROM blink_purchase_order_items i WHERE i.order_id=o.id) AS item_count
       FROM blink_purchase_orders o
       JOIN companies bc ON bc.id=o.buyer_company_id
       JOIN companies sc ON sc.id=o.supplier_company_id
       WHERE ${where}
       ORDER BY o.updated_at DESC LIMIT 100`,
      [company.id],
    );
    return NextResponse.json({orders:result.rows,role:company.role});
  } catch(error) {
    console.error("GET /api/market/orders:",error);
    return NextResponse.json({error:"Unable to load purchase orders."},{status:500});
  }
}

export async function POST(request:NextRequest) {
  const userId=await currentUserId();
  if(!userId)return NextResponse.json({error:"Authentication required."},{status:401});
  const body=await request.json().catch(()=>null);
  if(!body||typeof body!=="object"||Array.isArray(body))return NextResponse.json({error:"Invalid request body."},{status:400});

  try {
    const company=await activeCompany(userId);
    if(!canManage(company))return NextResponse.json({error:"Only a company Owner/Admin can create purchase orders."},{status:403});
    const quoteId=clean(body.quotationId,36);
    const terms=clean(body.terms,3000);
    if(!isUuid(quoteId))return NextResponse.json({error:"Choose a valid accepted quotation."},{status:400});

    const client=await db.connect();
    let orderId="";
    try {
      await client.query("BEGIN");
      const quote=await client.query(
        `SELECT q.id,q.rfq_id,q.status,q.supplier_company_id,q.unit_price,q.currency,q.quantity,q.lead_time_days,
                r.buyer_company_id,r.product_id,r.title,r.requirements,r.status AS rfq_status
         FROM blink_quotations q
         JOIN blink_rfqs r ON r.id=q.rfq_id
         JOIN companies supplier ON supplier.id=q.supplier_company_id AND supplier.status='active'
         WHERE q.id=$1 AND r.buyer_company_id=$2
         FOR UPDATE OF q,r`,
        [quoteId,company!.id],
      );
      const row=quote.rows[0];
      if(!row||row.rfq_status!=="closed"||row.status==="rejected") {
        await client.query("ROLLBACK");
        return NextResponse.json({error:"The quotation or RFQ is not available for an order."},{status:404});
      }
      if(row.supplier_company_id===company!.id) {
        await client.query("ROLLBACK");
        return NextResponse.json({error:"Your company cannot purchase from itself."},{status:400});
      }
      const existing=await client.query("SELECT id FROM blink_purchase_orders WHERE quotation_id=$1",[quoteId]);
      if(existing.rows[0]) {
        await client.query("ROLLBACK");
        return NextResponse.json({error:"A purchase order already exists for this quotation.",orderId:existing.rows[0].id},{status:409});
      }
      if(row.status!=="accepted") {
        await client.query("ROLLBACK");
        return NextResponse.json({error:"Only an accepted quotation can become a purchase order."},{status:400});
      }

      const order=await client.query(
        `INSERT INTO blink_purchase_orders
          (rfq_id,quotation_id,buyer_company_id,supplier_company_id,created_by,status,currency,total_amount,expected_delivery_at,terms)
         VALUES($1,$2,$3,$4,$5,'pending_supplier_confirmation',$6,($7::numeric*$8::int),
                CASE WHEN $9::int IS NULL THEN NULL ELSE NOW()+($9::int*INTERVAL '1 day') END,$10)
         RETURNING id,status,total_amount,currency,expected_delivery_at`,
        [row.rfq_id,quoteId,company!.id,row.supplier_company_id,userId,row.currency,
         row.unit_price,row.quantity,row.lead_time_days,terms],
      );
      orderId=order.rows[0].id;
      await client.query(
        `INSERT INTO blink_purchase_order_items(order_id,product_id,description,quantity,unit_price,currency,line_total)
         VALUES($1,$2,$3,$4,$5,$6,($5::numeric*$4::int))`,
        [orderId,row.product_id,row.title+" — "+(row.requirements||""),row.quantity,row.unit_price,row.currency],
      );
      await client.query(
        "INSERT INTO blink_order_status_history(order_id,changed_by,from_status,to_status,note) VALUES($1,$2,NULL,'pending_supplier_confirmation','Purchase order created from accepted quotation.')",
        [orderId,userId],
      );
      await client.query("COMMIT");
      await notifyCompany(row.supplier_company_id,userId,"market.order_received","New purchase order","Your company received a purchase order.",orderId);
      return NextResponse.json({order:order.rows[0]}, {status:201});
    } catch(error) {
      await client.query("ROLLBACK").catch(()=>undefined);
      throw error;
    } finally {
      client.release();
    }
  } catch(error) {
    console.error("POST /api/market/orders:",error);
    return NextResponse.json({error:"Unable to create purchase order."},{status:500});
  }
}

export async function PATCH(request:NextRequest) {
  const userId=await currentUserId();
  if(!userId)return NextResponse.json({error:"Authentication required."},{status:401});
  const body=await request.json().catch(()=>null);
  if(!body||typeof body!=="object"||Array.isArray(body))return NextResponse.json({error:"Invalid request body."},{status:400});

  const action=clean(body.action,24);
  const orderId=clean(body.orderId,36);
  if(!isUuid(orderId)||!["respond","cancel","advance"].includes(action))return NextResponse.json({error:"Invalid order action."},{status:400});

  try {
    const company=await activeCompany(userId);
    if(!canManage(company))return NextResponse.json({error:"Only a company Owner/Admin can manage purchase orders."},{status:403});

    const client=await db.connect();
    let resultOrder:any=null;
    let notifyCompanyId:string|null=null;
    let notificationType="";
    try {
      await client.query("BEGIN");
      const order=await client.query(
        "SELECT * FROM blink_purchase_orders WHERE id=$1 AND (buyer_company_id=$2 OR supplier_company_id=$2) FOR UPDATE",
        [orderId,company!.id],
      );
      const row=order.rows[0];
      if(!row) {
        await client.query("ROLLBACK");
        return NextResponse.json({error:"Purchase order not found for your company."},{status:404});
      }
      let nextStatus:string|null=null;
      let note="";

      if(action==="respond") {
        if(row.supplier_company_id!==company!.id||row.status!=="pending_supplier_confirmation") {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"Only the supplier can respond to a pending purchase order."},{status:403});
        }
        const decision=body.decision;
        if(!["accept","reject"].includes(decision)) {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"Choose accept or reject."},{status:400});
        }
        nextStatus=decision==="accept"?"confirmed":"rejected";
        note=decision==="accept"?"Supplier confirmed the purchase order.":"Supplier rejected the purchase order.";
        notifyCompanyId=row.buyer_company_id;
        notificationType="market.order_"+nextStatus;
      } else if(action==="cancel") {
        if(row.buyer_company_id!==company!.id||row.status!=="pending_supplier_confirmation") {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"Only the buyer can cancel an order awaiting supplier confirmation."},{status:403});
        }
        nextStatus="cancelled";
        note="Buyer cancelled before supplier confirmation.";
        notifyCompanyId=row.supplier_company_id;
        notificationType="market.order_cancelled";
      } else {
        const next=clean(body.nextStatus,24);
        if(row.supplier_company_id===company!.id&&row.status==="confirmed"&&next==="in_fulfillment") {
          nextStatus="in_fulfillment";
          note="Supplier started order fulfillment.";
          notifyCompanyId=row.buyer_company_id;
          notificationType="market.order_in_fulfillment";
        } else if(row.buyer_company_id===company!.id&&row.status==="delivered"&&next==="completed") {
          nextStatus="completed";
          note="Buyer confirmed order completion.";
          notifyCompanyId=row.supplier_company_id;
          notificationType="market.order_completed";
        } else {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"This order status transition is not allowed. Shipping and delivery status must come from Logistics verification."},{status:400});
        }
      }

      const updated=await client.query(
        `UPDATE blink_purchase_orders
         SET status=$2::varchar,updated_at=NOW(),
             confirmed_at=CASE WHEN $3::boolean THEN NOW() ELSE confirmed_at END,
             closed_at=CASE WHEN $4::boolean THEN NOW() ELSE closed_at END
         WHERE id=$1 RETURNING id,status,updated_at`,
        [
          orderId,
          nextStatus,
          nextStatus==="confirmed",
          ["rejected","cancelled","completed"].includes(nextStatus),
        ],
      );
      await client.query(
        "INSERT INTO blink_order_status_history(order_id,changed_by,from_status,to_status,note) VALUES($1,$2,$3,$4,$5)",
        [orderId,userId,row.status,nextStatus,note],
      );
      resultOrder=updated.rows[0];
      await client.query("COMMIT");
    } catch(error) {
      await client.query("ROLLBACK").catch(()=>undefined);
      throw error;
    } finally {
      client.release();
    }

    if(notifyCompanyId) {
      await notifyCompany(notifyCompanyId,userId,notificationType,"Purchase order updated","A purchase order status has changed.",orderId);
    }
    return NextResponse.json({order:resultOrder});
  } catch(error) {
    console.error("PATCH /api/market/orders:",error);
    return NextResponse.json({error:"Unable to update purchase order."},{status:500});
  }
}
