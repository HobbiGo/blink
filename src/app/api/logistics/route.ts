import { NextRequest, NextResponse } from "next/server";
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

function clean(value:unknown,max=1000) {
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

async function notifyCompany(companyId:string,actorId:number,eventType:string,title:string,body:string,shipmentId:string) {
  try {
    const recipients=await db.query(
      "SELECT user_id FROM company_members WHERE company_id=$1 AND membership_status='active' AND role IN ('owner','admin') AND user_id<>$2",
      [companyId,actorId],
    );
    await Promise.all(recipients.rows.map(async (row:any)=>{
      try {
        await createNotification({
          recipientId:row.user_id,actorId,eventType,title,body,
          actionUrl:"/logistics",
          entityType:"shipment",entityId:shipmentId,
          idempotencyKey:"logistics:"+shipmentId+":"+eventType+":"+row.user_id,
        });
      } catch(error) { console.error("Logistics notification:",error); }
    }));
  } catch(error) { console.error("Logistics notification lookup:",error); }
}

export async function GET(request:NextRequest) {
  const userId=await currentUserId();
  if(!userId)return NextResponse.json({error:"Authentication required."},{status:401});
  try {
    const company=await activeCompany(userId);
    if(!company)return NextResponse.json({error:"Switch to an active Company Account to view Logistics."},{status:403});

    const shipmentId=clean(request.nextUrl.searchParams.get("shipmentId"),36);
    if(shipmentId) {
      if(!isUuid(shipmentId))return NextResponse.json({error:"Invalid shipment ID."},{status:400});
      const shipment=await db.query(
        `SELECT s.*,o.id AS order_id,o.status AS order_status,o.total_amount,o.currency,
                bc.company_name AS buyer_company,sc.company_name AS supplier_company,
                CASE WHEN o.buyer_company_id=$2 THEN 'buyer' ELSE 'supplier' END AS viewer_side
         FROM blink_shipments s
         JOIN blink_purchase_orders o ON o.id=s.order_id
         JOIN companies bc ON bc.id=o.buyer_company_id
         JOIN companies sc ON sc.id=o.supplier_company_id
         WHERE s.id=$1 AND (o.buyer_company_id=$2 OR o.supplier_company_id=$2)
         LIMIT 1`,
        [shipmentId,company.id],
      );
      if(!shipment.rows[0])return NextResponse.json({error:"Shipment not found or access denied."},{status:404});
      const [events,charges]=await Promise.all([
        db.query(
          `SELECT e.*,COALESCE(u.name,'BLINK Member') AS reported_by_name
           FROM blink_shipment_events e
           LEFT JOIN users u ON u.id=e.reported_by
           WHERE e.shipment_id=$1 ORDER BY e.created_at ASC`,
          [shipmentId],
        ),
        db.query(
          `SELECT c.*,pc.company_name AS payer_company,COALESCE(payee.company_name,c.payee_name) AS payee_display
           FROM blink_shipment_charges c
           JOIN companies pc ON pc.id=c.payer_company_id
           LEFT JOIN companies payee ON payee.id=c.payee_company_id
           WHERE c.shipment_id=$1 ORDER BY c.created_at ASC`,
          [shipmentId],
        ),
      ]);
      return NextResponse.json({shipment:shipment.rows[0],events:events.rows,charges:charges.rows,role:company.role});
    }

    const [shipments,readyOrders]=await Promise.all([
      db.query(
        `SELECT s.id,s.order_id,s.carrier,s.tracking_number,s.tracking_url,s.status,
                s.shipped_at,s.delivered_at,s.updated_at,o.total_amount,o.currency,
                bc.company_name AS buyer_company,sc.company_name AS supplier_company,
                CASE WHEN o.buyer_company_id=$1 THEN 'buyer' ELSE 'supplier' END AS viewer_side
         FROM blink_shipments s
         JOIN blink_purchase_orders o ON o.id=s.order_id
         JOIN companies bc ON bc.id=o.buyer_company_id
         JOIN companies sc ON sc.id=o.supplier_company_id
         WHERE o.buyer_company_id=$1 OR o.supplier_company_id=$1
         ORDER BY s.updated_at DESC LIMIT 100`,
        [company.id],
      ),
      db.query(
        `SELECT o.id,o.total_amount,o.currency,o.updated_at,bc.company_name AS buyer_company,
                (SELECT COUNT(*)::int FROM blink_purchase_order_items i WHERE i.order_id=o.id) AS item_count
         FROM blink_purchase_orders o
         JOIN companies bc ON bc.id=o.buyer_company_id
         WHERE o.supplier_company_id=$1 AND o.status='in_fulfillment'
           AND NOT EXISTS (SELECT 1 FROM blink_shipments s WHERE s.order_id=o.id)
         ORDER BY o.updated_at ASC LIMIT 100`,
        [company.id],
      ),
    ]);
    return NextResponse.json({shipments:shipments.rows,readyOrders:readyOrders.rows,role:company.role});
  } catch(error) {
    console.error("GET /api/logistics:",error);
    return NextResponse.json({error:"Unable to load Logistics."},{status:500});
  }
}

export async function POST(request:NextRequest) {
  const userId=await currentUserId();
  if(!userId)return NextResponse.json({error:"Authentication required."},{status:401});
  const body=await request.json().catch(()=>null);
  if(!body||typeof body!=="object"||Array.isArray(body))return NextResponse.json({error:"Invalid request body."},{status:400});

  const action=clean(body.action,24);
  if(!["createShipment","recordCharge"].includes(action))return NextResponse.json({error:"Unknown Logistics action."},{status:400});

  try {
    const company=await activeCompany(userId);
    if(!canManage(company))return NextResponse.json({error:"Only a company Owner/Admin can manage shipment records."},{status:403});

    if(action==="recordCharge") {
      const shipmentId=clean(body.shipmentId,36);
      const amount=Number(body.amount);
      const currency=clean(body.currency,3).toUpperCase();
      const chargeType=clean(body.chargeType,24)||"shipping";
      const payeeName=clean(body.payeeName,180);
      const externalReference=clean(body.externalReference,180);
      if(!isUuid(shipmentId)||!Number.isFinite(amount)||amount<=0||!/^[A-Z]{3}$/.test(currency)||
         !["shipping","insurance","customs","handling","other"].includes(chargeType)||payeeName.length<2) {
        return NextResponse.json({error:"Enter a valid shipment, charge type, payee, positive amount, and 3-letter currency."},{status:400});
      }
      const shipment=await db.query(
        `SELECT s.id,o.buyer_company_id,o.supplier_company_id,o.currency
         FROM blink_shipments s JOIN blink_purchase_orders o ON o.id=s.order_id
         WHERE s.id=$1 AND (o.buyer_company_id=$2 OR o.supplier_company_id=$2)`,
        [shipmentId,company!.id],
      );
      const row=shipment.rows[0];
      if(!row)return NextResponse.json({error:"Shipment not found for your company."},{status:404});
      const payerCompanyId=body.payerSide==="supplier"?row.supplier_company_id:row.buyer_company_id;
      if(payerCompanyId!==company!.id) {
        return NextResponse.json({error:"You can only record a charge payable by your own company."},{status:403});
      }
      const inserted=await db.query(
        `INSERT INTO blink_shipment_charges
          (shipment_id,payer_company_id,counterparty_company_id,payee_name,charge_type,amount,currency,source,external_reference,created_by)
         VALUES($1,$2,$9,$3,$4,$5,$6,'manual',$7,$8) RETURNING *`,
        [shipmentId,payerCompanyId,payeeName,chargeType,amount.toFixed(2),currency,externalReference||null,userId,payerCompanyId===row.buyer_company_id?row.supplier_company_id:row.buyer_company_id],
      );
      return NextResponse.json({charge:inserted.rows[0],notice:"Shipment charge recorded for Finance reconciliation. It is not marked paid."},{status:201});
    }
    const orderId=clean(body.orderId,36);
    const carrier=clean(body.carrier,120);
    const trackingNumber=clean(body.trackingNumber,160);
    const trackingUrl=clean(body.trackingUrl,1000);
    const note=clean(body.note,1000);
    const location=clean(body.location,180);
    if(!isUuid(orderId)||carrier.length<2||trackingNumber.length<3) {
      return NextResponse.json({error:"Enter an order, carrier, and tracking number."},{status:400});
    }
    if(trackingUrl) {
      try {
        const url=new URL(trackingUrl);
        if(url.protocol!=="https:")throw new Error("HTTPS required");
      } catch {
        return NextResponse.json({error:"Tracking URL must be a valid HTTPS link."},{status:400});
      }
    }

    const client=await db.connect();
    let shipment:any=null;
    let buyerCompanyId:string|null=null;
    try {
      await client.query("BEGIN");
      const order=await client.query(
        "SELECT * FROM blink_purchase_orders WHERE id=$1 AND supplier_company_id=$2 FOR UPDATE",
        [orderId,company!.id],
      );
      const row=order.rows[0];
      if(!row||row.status!=="in_fulfillment") {
        await client.query("ROLLBACK");
        return NextResponse.json({error:"Only an order in fulfillment can be shipped."},{status:409});
      }
      const existing=await client.query("SELECT id FROM blink_shipments WHERE order_id=$1",[orderId]);
      if(existing.rows[0]) {
        await client.query("ROLLBACK");
        return NextResponse.json({error:"A shipment already exists for this purchase order."},{status:409});
      }
      const created=await client.query(
        `INSERT INTO blink_shipments(order_id,carrier,tracking_number,tracking_url,status,created_by)
         VALUES($1,$2,$3,$4,'in_transit',$5) RETURNING *`,
        [orderId,carrier,trackingNumber,trackingUrl||null,userId],
      );
      shipment=created.rows[0];
      buyerCompanyId=row.buyer_company_id;
      await client.query(
        "INSERT INTO blink_shipment_events(shipment_id,status,note,location,source,reported_by) VALUES($1,'in_transit',$2,$3,'manual',$4)",
        [shipment.id,note||"Supplier entered shipment tracking details.",location||null,userId],
      );
      await client.query(
        "UPDATE blink_purchase_orders SET status='shipped',updated_at=NOW() WHERE id=$1",
        [orderId],
      );
      await client.query(
        "INSERT INTO blink_order_status_history(order_id,changed_by,from_status,to_status,note) VALUES($1,$2,'in_fulfillment','shipped','Supplier recorded a manual shipment reference.')",
        [orderId,userId],
      );
      await client.query("COMMIT");
    } catch(error) {
      await client.query("ROLLBACK").catch(()=>undefined);
      throw error;
    } finally {
      client.release();
    }

    if(buyerCompanyId)await notifyCompany(buyerCompanyId,userId,"logistics.shipment_created","Order shipment recorded","The supplier entered shipment tracking details.",shipment.id);
    return NextResponse.json({shipment,source:"manual"},{status:201});
  } catch(error) {
    console.error("POST /api/logistics:",error);
    return NextResponse.json({error:"Unable to create shipment."},{status:500});
  }
}

export async function PATCH(request:NextRequest) {
  const userId=await currentUserId();
  if(!userId)return NextResponse.json({error:"Authentication required."},{status:401});
  const body=await request.json().catch(()=>null);
  if(!body||typeof body!=="object"||Array.isArray(body))return NextResponse.json({error:"Invalid request body."},{status:400});

  const action=clean(body.action,24);
  const shipmentId=clean(body.shipmentId,36);
  if(!isUuid(shipmentId)||!["confirmDelivery","addUpdate"].includes(action)) {
    return NextResponse.json({error:"Invalid shipment action."},{status:400});
  }

  try {
    const company=await activeCompany(userId);
    if(!canManage(company))return NextResponse.json({error:"Only a company Owner/Admin can update shipment records."},{status:403});

    const client=await db.connect();
    let shipment:any=null;
    let notifyCompanyId:string|null=null;
    try {
      await client.query("BEGIN");
      const result=await client.query(
        `SELECT s.*,o.buyer_company_id,o.supplier_company_id,o.status AS order_status
         FROM blink_shipments s
         JOIN blink_purchase_orders o ON o.id=s.order_id
         WHERE s.id=$1 AND (o.buyer_company_id=$2 OR o.supplier_company_id=$2)
         FOR UPDATE OF s,o`,
        [shipmentId,company!.id],
      );
      const row=result.rows[0];
      if(!row) {
        await client.query("ROLLBACK");
        return NextResponse.json({error:"Shipment not found for your company."},{status:404});
      }

      if(action==="confirmDelivery") {
        if(row.buyer_company_id!==company!.id||row.status!=="in_transit"||row.order_status!=="shipped") {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"Only the buyer can confirm receipt of an in-transit shipment."},{status:403});
        }
        const updated=await client.query(
          "UPDATE blink_shipments SET status='delivered',delivered_at=NOW(),updated_at=NOW() WHERE id=$1 RETURNING *",
          [shipmentId],
        );
        await client.query(
          "INSERT INTO blink_shipment_events(shipment_id,status,note,source,reported_by) VALUES($1,'delivered','Buyer confirmed delivery.','manual',$2)",
          [shipmentId,userId],
        );
        await client.query(
          "UPDATE blink_purchase_orders SET status='delivered',updated_at=NOW() WHERE id=$1",
          [row.order_id],
        );
        await client.query(
          "INSERT INTO blink_order_status_history(order_id,changed_by,from_status,to_status,note) VALUES($1,$2,'shipped','delivered','Buyer confirmed delivery.')",
          [row.order_id,userId],
        );
        shipment=updated.rows[0];
        notifyCompanyId=row.supplier_company_id;
      } else {
        if(!["buyer_company_id","supplier_company_id"].some((key)=>row[key]===company!.id)||row.status==="delivered") {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"Shipment update is not available."},{status:403});
        }
        const status=clean(body.status,24);
        const transitions:Record<string,string[]>={in_transit:["in_transit","exception","returned"],exception:["in_transit","exception","returned"],returned:[],delivered:[]};
        if(!["in_transit","exception","returned"].includes(status)) {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"Choose a supported manual shipment status."},{status:400});
        }
        if(!(transitions[row.status]||[]).includes(status)) {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"This shipment status transition is not allowed. Delivered shipments must be confirmed by the buyer or carrier."},{status:409});
        }
        const note=clean(body.note,1000);
        const location=clean(body.location,180);
        const updated=await client.query(
          "UPDATE blink_shipments SET status=$2,updated_at=NOW() WHERE id=$1 RETURNING *",
          [shipmentId,status],
        );
        await client.query(
          "INSERT INTO blink_shipment_events(shipment_id,status,note,location,source,reported_by) VALUES($1,$2,$3,$4,'manual',$5)",
          [shipmentId,status,note,location||null,userId],
        );
        shipment=updated.rows[0];
        notifyCompanyId=row.buyer_company_id===company!.id?row.supplier_company_id:row.buyer_company_id;
      }
      await client.query("COMMIT");
    } catch(error) {
      await client.query("ROLLBACK").catch(()=>undefined);
      throw error;
    } finally {
      client.release();
    }

    if(notifyCompanyId)await notifyCompany(notifyCompanyId,userId,"logistics.shipment_updated","Shipment status updated","A manual shipment tracking update was recorded.",shipmentId);
    return NextResponse.json({shipment,source:"manual"});
  } catch(error) {
    console.error("PATCH /api/logistics:",error);
    return NextResponse.json({error:"Unable to update shipment."},{status:500});
  }
}
