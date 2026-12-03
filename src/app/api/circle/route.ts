import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
export const runtime = "nodejs";
async function uid(){const s=await auth();const n=Number(s?.user?.id);return Number.isSafeInteger(n)&&n>0?n:null;}
const clean=(v:unknown,max=5000)=>typeof v==="string"?v.trim().slice(0,max):"";
export async function GET(req:NextRequest){
 const user=await uid(); if(!user)return NextResponse.json({error:"Authentication required."},{status:401});
 const circleId=req.nextUrl.searchParams.get("circleId");
 try{
  if(circleId){
   const c=await db.query(`SELECT c.*,m.role,m.status AS membership_status FROM blink_circles c LEFT JOIN blink_circle_members m ON m.circle_id=c.id AND m.user_id=$2 WHERE c.id=$1 AND (c.visibility='public' OR m.status IN ('active','pending'))`,[circleId,user]);
   if(!c.rows[0])return NextResponse.json({error:"Circle not found or access denied."},{status:404});
   const posts=await db.query(`SELECT p.id,p.content,p.created_at,u.name AS author_name FROM blink_circle_posts p JOIN users u ON u.id=p.author_id WHERE p.circle_id=$1 ORDER BY p.created_at DESC LIMIT 50`,[circleId]);
   return NextResponse.json({circle:c.rows[0],posts:posts.rows});
  }
  const q=clean(req.nextUrl.searchParams.get("q"),80);
  const rows=await db.query(`SELECT c.id,c.name,c.slug,c.description,c.visibility,c.created_at,COALESCE(m.status,'none') AS membership_status,(SELECT COUNT(*)::int FROM blink_circle_members x WHERE x.circle_id=c.id AND x.status='active') AS member_count FROM blink_circles c LEFT JOIN blink_circle_members m ON m.circle_id=c.id AND m.user_id=$1 WHERE (c.visibility='public' OR m.status='active') AND ($2='' OR c.name ILIKE '%'||$2||'%' OR c.description ILIKE '%'||$2||'%') ORDER BY c.created_at DESC LIMIT 60`,[user,q]);
  return NextResponse.json({circles:rows.rows});
 }catch(e){console.error("GET circle",e);return NextResponse.json({error:"Unable to load Circle. Apply the Circle/Hub/Market migration first."},{status:500});}
}
export async function POST(req:NextRequest){
 const user=await uid();if(!user)return NextResponse.json({error:"Authentication required."},{status:401});
 const b=await req.json().catch(()=>null);if(!b)return NextResponse.json({error:"Invalid request."},{status:400});
 const action=clean(b.action,30);
 try{
  if(action==="create"){
   const name=clean(b.name,120),description=clean(b.description,2000),visibility=b.visibility==="private"?"private":"public";
   if(name.length<3)return NextResponse.json({error:"Circle name must contain at least 3 characters."},{status:400});
   const slug=name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,120)+"-"+randomUUID().slice(0,8);
   const client=await db.connect();try{await client.query("BEGIN");const r=await client.query(`INSERT INTO blink_circles(name,slug,description,visibility,owner_id) VALUES($1,$2,$3,$4,$5) RETURNING *`,[name,slug,description,visibility,user]);await client.query(`INSERT INTO blink_circle_members(circle_id,user_id,role,status,joined_at) VALUES($1,$2,'owner','active',NOW())`,[r.rows[0].id,user]);await client.query("COMMIT");return NextResponse.json({circle:r.rows[0]},{status:201});}catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
  }
  if(action==="join"){
   const id=clean(b.circleId,64);const c=await db.query("SELECT id,visibility FROM blink_circles WHERE id=$1",[id]);if(!c.rows[0])return NextResponse.json({error:"Circle not found."},{status:404});
   const status=c.rows[0].visibility==="public"?"active":"pending";
   await db.query(`INSERT INTO blink_circle_members(circle_id,user_id,status,joined_at) VALUES($1,$2,$3,CASE WHEN $3='active' THEN NOW() ELSE NULL END) ON CONFLICT(circle_id,user_id) DO NOTHING`,[id,user,status]);
   return NextResponse.json({success:true,status});
  }
  if(action==="post"){
   const id=clean(b.circleId,64),content=clean(b.content,5000);if(!content)return NextResponse.json({error:"Post content is required."},{status:400});
   const m=await db.query("SELECT status FROM blink_circle_members WHERE circle_id=$1 AND user_id=$2",[id,user]);if(m.rows[0]?.status!=="active")return NextResponse.json({error:"Join this Circle before posting."},{status:403});
   const r=await db.query("INSERT INTO blink_circle_posts(circle_id,author_id,content) VALUES($1,$2,$3) RETURNING *",[id,user,content]);return NextResponse.json({post:r.rows[0]},{status:201});
  }
  return NextResponse.json({error:"Unknown Circle action."},{status:400});
 }catch(e){console.error("POST circle",e);return NextResponse.json({error:"Circle action failed. Check database migration and permissions."},{status:500});}
}
export async function PATCH(req:NextRequest){
 const user=await uid();if(!user)return NextResponse.json({error:"Authentication required."},{status:401});
 const b=await req.json().catch(()=>null);const id=clean(b?.circleId,64),target=Number(b?.userId),action=clean(b?.action,20);
 if(!id||!Number.isSafeInteger(target)||target<=0||!["approve","ban","remove"].includes(action))return NextResponse.json({error:"Invalid membership action."},{status:400});
 try{const r=await db.query(`UPDATE blink_circle_members m SET status=CASE WHEN $4='approve' THEN 'active' WHEN $4='ban' THEN 'banned' ELSE 'banned' END, joined_at=CASE WHEN $4='approve' THEN COALESCE(m.joined_at,NOW()) ELSE m.joined_at END FROM blink_circles c WHERE m.circle_id=c.id AND m.circle_id=$1 AND m.user_id=$2 AND c.owner_id=$3 AND ($4 <> 'remove' OR m.status <> 'active') RETURNING m.user_id,m.status`,[id,target,user,action]);if(!r.rows[0])return NextResponse.json({error:"Only the Circle owner can manage this membership."},{status:403});return NextResponse.json({membership:r.rows[0]});}catch(e){console.error(e);return NextResponse.json({error:"Unable to update membership."},{status:500});}
}
