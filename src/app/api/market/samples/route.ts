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

async function notifyCompany(companyId:string,actorId:number,eventType:string,title:string,body:string,sampleId:string) {
  try {
    const recipients=await db.query(
      "SELECT user_id FROM company_members WHERE company_id=$1 AND membership_status='active' AND role IN ('owner','admin') AND user_id<>$2",
      [companyId,actorId],
    );
    await Promise.all(recipients.rows.map(async (row:any)=>{
      try {
        await createNotification({
          recipientId:row.user_id,actorId,eventType,title,body,
          actionUrl:"/market?view=samples",
          entityType:"sample_request",entityId:sampleId,
          idempotencyKey:"market-sample:"+sampleId+":"+eventType+":"+row.user_id,
        });
      } catch(error) { console.error("Sample notification:",error); }
    }));
  } catch(error) { console.error("Sample notification lookup:",error); }
}

export async function GET(request:NextRequest) {
  const userId=await currentUserId();
  if(!userId)return NextResponse.json({error:"Authentication required."},{status:401});
  try {
    const company=await activeCompany(userId);
    if(!company)return NextResponse.json({error:"Switch to an active Company Account to view sample requests."},{status:403});
    const sampleId=clean(request.nextUrl.searchParams.get("sampleId"),36);
    if(sampleId) {
      if(!isUuid(sampleId))return NextResponse.json({error:"Invalid sample request ID."},{status:400});
      const sample=await db.query(
        `SELECT s.*,p.name AS product_name,bc.company_name AS buyer_company,
                sc.company_name AS supplier_company,
                CASE WHEN s.buyer_company_id=$2 THEN 'buyer' ELSE 'supplier' END AS viewer_side
         FROM blink_sample_requests s
         JOIN blink_products p ON p.id=s.product_id
         JOIN companies bc ON bc.id=s.buyer_company_id
         JOIN companies sc ON sc.id=s.supplier_company_id
         WHERE s.id=$1 AND (s.buyer_company_id=$2 OR s.supplier_company_id=$2)
         LIMIT 1`,
        [sampleId,company.id],
      );
      if(!sample.rows[0])return NextResponse.json({error:"Sample request not found or access denied."},{status:404});
      const history=await db.query(
        `SELECT h.*,COALESCE(u.name,'BLINK Member') AS changed_by_name
         FROM blink_sample_status_history h
         LEFT JOIN users u ON u.id=h.changed_by
         WHERE h.sample_request_id=$1 ORDER BY h.created_at ASC`,
        [sampleId],
      );
      return NextResponse.json({sample:sample.rows[0],history:history.rows,role:company.role});
    }

    const result=await db.query(
      `SELECT s.id,s.product_id,s.quantity,s.message,s.sample_cost,s.currency,s.status,
              s.supplier_note,s.tracking_reference,s.created_at,s.updated_at,
              p.name AS product_name,bc.company_name AS buyer_company,sc.company_name AS supplier_company,
              CASE WHEN s.buyer_company_id=$1 THEN 'buyer' ELSE 'supplier' END AS viewer_side
       FROM blink_sample_requests s
       JOIN blink_products p ON p.id=s.product_id
       JOIN companies bc ON bc.id=s.buyer_company_id
       JOIN companies sc ON sc.id=s.supplier_company_id
       WHERE s.buyer_company_id=$1 OR s.supplier_company_id=$1
       ORDER BY s.updated_at DESC LIMIT 100`,
      [company.id],
    );
    return NextResponse.json({samples:result.rows,role:company.role});
  } catch(error) {
    console.error("GET /api/market/samples:",error);
    return NextResponse.json({error:"Unable to load sample requests."},{status:500});
  }
}

export async function POST(request:NextRequest) {
  const userId=await currentUserId();
  if(!userId)return NextResponse.json({error:"Authentication required."},{status:401});
  const body=await request.json().catch(()=>null);
  if(!body||typeof body!=="object"||Array.isArray(body))return NextResponse.json({error:"Invalid request body."},{status:400});

  try {
    const company=await activeCompany(userId);
    if(!company)return NextResponse.json({error:"An active Buyer Company Account is required."},{status:403});
    const productId=clean(body.productId,36);
    const quantity=Number(body.quantity||1);
    const message=clean(body.message,2000);
    if(!isUuid(productId)||!Number.isSafeInteger(quantity)||quantity<1||quantity>1000) {
      return NextResponse.json({error:"Choose a valid product and sample quantity."},{status:400});
    }

    const product=await db.query(
      `SELECT p.id,p.company_id FROM blink_products p
       JOIN companies supplier ON supplier.id=p.company_id AND supplier.status='active'
       WHERE p.id=$1 AND p.status='published'
         AND (p.listing_expires_at IS NULL OR p.listing_expires_at>NOW())`,
      [productId],
    );
    if(!product.rows[0])return NextResponse.json({error:"Product listing is unavailable."},{status:404});
    if(product.rows[0].company_id===company.id)return NextResponse.json({error:"Your company cannot request its own product sample."},{status:400});

    const result=await db.query(
      `INSERT INTO blink_sample_requests(product_id,buyer_company_id,supplier_company_id,requested_by,quantity,message)
       VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
      [productId,company.id,product.rows[0].company_id,userId,quantity,message],
    );
    const sample=result.rows[0];
    await db.query(
      "INSERT INTO blink_sample_status_history(sample_request_id,changed_by,from_status,to_status,note) VALUES($1,$2,NULL,'pending','Sample request submitted by buyer.')",
      [sample.id,userId],
    );
    await notifyCompany(product.rows[0].company_id,userId,"market.sample_received","New sample request","Your company received a product sample request.",sample.id);
    return NextResponse.json({sample},{status:201});
  } catch(error) {
    console.error("POST /api/market/samples:",error);
    return NextResponse.json({error:"Unable to create sample request."},{status:500});
  }
}

export async function PATCH(request:NextRequest) {
  const userId=await currentUserId();
  if(!userId)return NextResponse.json({error:"Authentication required."},{status:401});
  const body=await request.json().catch(()=>null);
  if(!body||typeof body!=="object"||Array.isArray(body))return NextResponse.json({error:"Invalid request body."},{status:400});

  const sampleId=clean(body.sampleId,36);
  const action=clean(body.action,24);
  if(!isUuid(sampleId)||!["approve","reject","ship","receive","cancel"].includes(action)) {
    return NextResponse.json({error:"Invalid sample request action."},{status:400});
  }

  try {
    const company=await activeCompany(userId);
    if(!canManage(company))return NextResponse.json({error:"Only a company Owner/Admin can manage sample requests."},{status:403});

    const client=await db.connect();
    let resultSample:any=null;
    let notifyCompanyId:string|null=null;
    let eventType="";
    try {
      await client.query("BEGIN");
      const result=await client.query("SELECT * FROM blink_sample_requests WHERE id=$1 AND (buyer_company_id=$2 OR supplier_company_id=$2) FOR UPDATE",[sampleId,company!.id]);
      const row=result.rows[0];
      if(!row) {
        await client.query("ROLLBACK");
        return NextResponse.json({error:"Sample request not found for your company."},{status:404});
      }

      let nextStatus:string|null=null;
      let note="";
      let sampleCost=Number(row.sample_cost);
      let currency=row.currency;
      let supplierNote=row.supplier_note;
      let trackingReference=row.tracking_reference;

      if(action==="approve"||action==="reject") {
        if(row.supplier_company_id!==company!.id||row.status!=="pending") {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"Only the supplier can approve or reject a pending sample request."},{status:403});
        }
        nextStatus=action==="approve"?"approved":"rejected";
        sampleCost=body.sampleCost===undefined||body.sampleCost===""?sampleCost:Number(body.sampleCost);
        currency=clean(body.currency,3).toUpperCase()||currency;
        supplierNote=clean(body.supplierNote,2000);
        if(!Number.isFinite(sampleCost)||sampleCost<0||!/^[A-Z]{3}$/.test(currency)) {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"Enter a valid sample cost and currency."},{status:400});
        }
        note=action==="approve"?"Supplier approved the sample request.":"Supplier rejected the sample request.";
        notifyCompanyId=row.buyer_company_id;
        eventType="market.sample_"+nextStatus;
      } else if(action==="ship") {
        if(row.supplier_company_id!==company!.id||row.status!=="approved") {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"Only the supplier can dispatch an approved sample request."},{status:403});
        }
        trackingReference=clean(body.trackingReference,160);
        supplierNote=clean(body.supplierNote,2000);
        if(!trackingReference){
          await client.query("ROLLBACK");
          return NextResponse.json({error:"Enter the shipment tracking reference before marking the sample as shipped."},{status:400});
        }
        nextStatus="shipped";
        note="Supplier marked the sample as shipped and provided a tracking reference.";
        notifyCompanyId=row.buyer_company_id;
        eventType="market.sample_shipped";
      } else if(action==="receive") {
        if(row.buyer_company_id!==company!.id||row.status!=="shipped") {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"Only the buyer can confirm receipt of a shipped sample."},{status:403});
        }
        nextStatus="received";
        note="Buyer confirmed receipt of the sample.";
        notifyCompanyId=row.supplier_company_id;
        eventType="market.sample_received_confirmed";
      } else {
        if(row.buyer_company_id!==company!.id||!["pending","approved"].includes(row.status)) {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"Only the buyer can cancel a pending or approved sample request."},{status:403});
        }
        nextStatus="cancelled";
        note="Buyer cancelled the sample request.";
        notifyCompanyId=row.supplier_company_id;
        eventType="market.sample_cancelled";
      }

      const updated=await client.query(
        `UPDATE blink_sample_requests
         SET status=$2,sample_cost=$3,currency=$4,supplier_note=$5,tracking_reference=$6,updated_at=NOW()
         WHERE id=$1 RETURNING *`,
        [sampleId,nextStatus,sampleCost,currency,supplierNote,trackingReference],
      );
      await client.query(
        "INSERT INTO blink_sample_status_history(sample_request_id,changed_by,from_status,to_status,note) VALUES($1,$2,$3,$4,$5)",
        [sampleId,userId,row.status,nextStatus,note],
      );
      resultSample=updated.rows[0];
      await client.query("COMMIT");
    } catch(error) {
      await client.query("ROLLBACK").catch(()=>undefined);
      throw error;
    } finally {
      client.release();
    }

    if(notifyCompanyId)await notifyCompany(notifyCompanyId,userId,eventType,"Sample request updated","A sample request status has changed.",sampleId);
    return NextResponse.json({sample:resultSample});
  } catch(error) {
    console.error("PATCH /api/market/samples:",error);
    return NextResponse.json({error:"Unable to update sample request."},{status:500});
  }
}
