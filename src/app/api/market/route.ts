import { NextRequest,NextResponse } from "next/server";
import { auth } from "@/lib/auth";import { db } from "@/lib/db";
export const runtime="nodejs";
async function uid(){const s=await auth();const n=Number(s?.user?.id);return Number.isSafeInteger(n)&&n>0?n:null;}
const str=(v:unknown,n=2000)=>typeof v==="string"?v.trim().slice(0,n):"";
async function activeCompany(user:number){const r=await db.query(`SELECT c.id,cm.role FROM user_account_settings s JOIN companies c ON c.id=s.active_company_id JOIN company_members cm ON cm.company_id=c.id AND cm.user_id=s.user_id AND cm.membership_status='active' WHERE s.user_id=$1 AND s.active_account_type='company' AND c.status='active' LIMIT 1`,[user]);return r.rows[0]||null;}
export async function GET(req:NextRequest){
 const user=await uid();if(!user)return NextResponse.json({error:"Authentication required."},{status:401});const view=req.nextUrl.searchParams.get("view")||"products",q=str(req.nextUrl.searchParams.get("q"),80);
 try{
  if(view==="rfqs"){const r=await db.query(`SELECT r.*,c.company_name AS buyer_company,p.name AS product_name FROM blink_rfqs r JOIN companies c ON c.id=r.buyer_company_id LEFT JOIN blink_products p ON p.id=r.product_id WHERE r.status='open' ORDER BY r.created_at DESC LIMIT 50`);return NextResponse.json({rfqs:r.rows});}
  const r=await db.query(`SELECT p.*,c.company_name,c.country,c.city FROM blink_products p JOIN companies c ON c.id=p.company_id WHERE p.status='published' AND (p.listing_expires_at IS NULL OR p.listing_expires_at>NOW()) AND ($1='' OR p.name ILIKE '%'||$1||'%' OR p.description ILIKE '%'||$1||'%' OR p.category ILIKE '%'||$1||'%') ORDER BY p.created_at DESC LIMIT 60`,[q]);return NextResponse.json({products:r.rows});
 }catch(e){console.error("GET market",e);return NextResponse.json({error:"Unable to load Market. Apply the Circle/Hub/Market migration first."},{status:500});}
}
export async function POST(req:NextRequest){
 const user=await uid();if(!user)return NextResponse.json({error:"Authentication required."},{status:401});const b=await req.json().catch(()=>null);if(!b)return NextResponse.json({error:"Invalid request."},{status:400});const action=str(b.action,24);
 try{
  const company=await activeCompany(user);
  if(action==="createProduct"){
   if(!company||!["owner","admin"].includes(company.role))return NextResponse.json({error:"An active company Owner/Admin account is required to list products."},{status:403});
   const name=str(b.name,180),description=str(b.description,4000),category=str(b.category,100),currency=str(b.currency,3).toUpperCase()||"USD",price=b.price===null||b.price===""?null:Number(b.price),moq=Number(b.moq||1),stock=b.stock===null||b.stock===""?null:Number(b.stock);
   if(!name||!Number.isInteger(moq)||moq<1||!(/^[A-Z]{3}$/.test(currency))||(price!==null&&(!Number.isFinite(price)||price<0))||(stock!==null&&(!Number.isInteger(stock)||stock<0)))return NextResponse.json({error:"Check product name, price, currency, MOQ and stock."},{status:400});
   const r=await db.query(`INSERT INTO blink_products(company_id,created_by,name,description,category,sku,price,currency,moq,stock_quantity,status,listing_expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'published',$11) RETURNING *`,[company.id,user,name,description,category||null,str(b.sku,80)||null,price,currency,moq,stock,b.listingExpiresAt||null]);return NextResponse.json({product:r.rows[0]},{status:201});
  }
  if(action==="createRfq"){
   if(!company)return NextResponse.json({error:"Switch to a Company Account to submit an RFQ."},{status:403});
   const title=str(b.title,180),quantity=Number(b.quantity),requirements=str(b.requirements,4000),currency=str(b.currency,3).toUpperCase()||"USD",targetPrice=b.targetPrice===""||b.targetPrice==null?null:Number(b.targetPrice);
   if(!title||!Number.isInteger(quantity)||quantity<1||!(/^[A-Z]{3}$/.test(currency))||(targetPrice!==null&&(!Number.isFinite(targetPrice)||targetPrice<0)))return NextResponse.json({error:"Check RFQ title, quantity, currency and target price."},{status:400});
   const r=await db.query(`INSERT INTO blink_rfqs(buyer_company_id,buyer_id,product_id,title,requirements,quantity,target_currency,target_price,deadline) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,[company.id,user,b.productId||null,title,requirements,quantity,currency,targetPrice,b.deadline||null]);return NextResponse.json({rfq:r.rows[0]},{status:201});
  }
  if(action==="quote"){
   if(!company)return NextResponse.json({error:"An active supplier company is required."},{status:403});
   const rfqId=str(b.rfqId,64),price=Number(b.unitPrice),quantity=Number(b.quantity),currency=str(b.currency,3).toUpperCase()||"USD";
   if(!Number.isFinite(price)||price<0||!Number.isInteger(quantity)||quantity<1||!(/^[A-Z]{3}$/.test(currency)))return NextResponse.json({error:"Invalid quotation values."},{status:400});
   const r=await db.query(`INSERT INTO blink_quotations(rfq_id,supplier_company_id,supplier_id,unit_price,currency,quantity,lead_time_days,notes) SELECT r.id,$2,$3,$4,$5,$6,$7,$8 FROM blink_rfqs r WHERE r.id=$1 AND r.status='open' AND r.buyer_company_id<>$2 ON CONFLICT(rfq_id,supplier_company_id) DO UPDATE SET unit_price=EXCLUDED.unit_price,currency=EXCLUDED.currency,quantity=EXCLUDED.quantity,lead_time_days=EXCLUDED.lead_time_days,notes=EXCLUDED.notes,status='submitted',updated_at=NOW() RETURNING *`,[rfqId,company.id,user,price,currency,quantity,b.leadTimeDays||null,str(b.notes,2000)]);if(!r.rows[0])return NextResponse.json({error:"RFQ unavailable or owned by your company."},{status:404});return NextResponse.json({quotation:r.rows[0]},{status:201});
  }
  return NextResponse.json({error:"Unknown Market action."},{status:400});
 }catch(e){console.error("POST market",e);return NextResponse.json({error:"Market action failed. Check database migration and company permissions."},{status:500});}
}
