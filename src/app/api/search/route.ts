import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime="nodejs";
export const dynamic="force-dynamic";

async function currentUserId() {
  const session=await auth();
  const id=Number(session?.user?.id);
  return Number.isSafeInteger(id)&&id>0?id:null;
}

function clean(value:unknown,max=80) {
  return typeof value==="string"?value.trim().slice(0,max):"";
}

export async function GET(request:NextRequest) {
  const userId=await currentUserId();
  if(!userId)return NextResponse.json({error:"Authentication required."},{status:401});
  const query=clean(request.nextUrl.searchParams.get("q"),80);
  if(query.length<2)return NextResponse.json({error:"Enter at least two characters to search."},{status:400});

  try {
    const pattern="%"+query.replace(/[\\%_]/g,"\\$&")+"%";
    const [profiles,companies,products,posts,circles,projects]=await Promise.all([
      db.query(
        `SELECT p.user_id,p.username,COALESCE(p.full_name,u.name,'BLINK Member') AS name,
                p.headline,p.city,p.country,p.avatar_url
         FROM personal_profiles p
         JOIN users u ON u.id=p.user_id
         WHERE (p.username ILIKE $1 OR p.full_name ILIKE $1 OR p.headline ILIKE $1)
           AND (
             p.visibility='public'
             OR p.user_id=$2
             OR (
               p.visibility='connections'
               AND EXISTS (
                 SELECT 1 FROM user_connections c
                 WHERE c.status='accepted'
                   AND ((c.requester_id=p.user_id AND c.recipient_id=$2)
                     OR (c.recipient_id=p.user_id AND c.requester_id=$2))
               )
             )
           )
         ORDER BY p.full_name NULLS LAST LIMIT 6`,
        [pattern,userId],
      ),
      db.query(
        `SELECT id,company_name,description,industry,country,city,logo_url
         FROM companies
         WHERE status='active'
           AND (company_name ILIKE $1 OR description ILIKE $1 OR industry ILIKE $1)
         ORDER BY company_name LIMIT 6`,
        [pattern],
      ),
      db.query(
        `SELECT p.id,p.name,p.description,p.category,p.price,p.currency,p.company_id,c.company_name
         FROM blink_products p
         JOIN companies c ON c.id=p.company_id AND c.status='active'
         WHERE p.status='published'
           AND (p.listing_expires_at IS NULL OR p.listing_expires_at>NOW())
           AND (p.name ILIKE $1 OR p.description ILIKE $1 OR p.category ILIKE $1)
         ORDER BY p.created_at DESC LIMIT 6`,
        [pattern],
      ),
      db.query(
        `SELECT p.id,p.title,p.content,p.publisher_type,p.company_id,
                COALESCE(c.company_name,u.name,'BLINK Member') AS publisher_name,
                p.published_at
         FROM feed_posts p
         LEFT JOIN companies c ON c.id=p.company_id
         LEFT JOIN users u ON u.id=p.author_id
         WHERE p.status='published'
           AND (p.title ILIKE $1 OR p.content ILIKE $1)
           AND (p.company_id IS NULL OR c.status='active')
         ORDER BY COALESCE(p.published_at,p.created_at) DESC LIMIT 6`,
        [pattern],
      ),
      db.query(
        `SELECT c.id,c.name,c.slug,c.description,c.visibility,
                (SELECT COUNT(*)::int FROM blink_circle_members m WHERE m.circle_id=c.id AND m.status='active') AS member_count
         FROM blink_circles c
         WHERE (c.name ILIKE $1 OR c.description ILIKE $1)
           AND (
             c.visibility='public'
             OR EXISTS (
               SELECT 1 FROM blink_circle_members m
               WHERE m.circle_id=c.id AND m.user_id=$2 AND m.status IN ('active','pending')
             )
           )
         ORDER BY c.created_at DESC LIMIT 6`,
        [pattern,userId],
      ),
      db.query(
        `SELECT p.id,p.name,p.description,p.status,h.id AS hub_id,h.name AS hub_name
         FROM blink_hub_projects p
         JOIN blink_hubs h ON h.id=p.hub_id
         JOIN blink_hub_members m ON m.hub_id=h.id AND m.user_id=$2
         WHERE p.name ILIKE $1 OR p.description ILIKE $1
         ORDER BY p.updated_at DESC LIMIT 6`,
        [pattern,userId],
      ),
    ]);

    return NextResponse.json({
      query,
      results:{
        people:profiles.rows.map((row:any)=>({
          id:String(row.user_id),type:"person",title:row.name,
          description:[row.headline,row.city,row.country].filter(Boolean).join(" · "),
          href:row.username?"/u/"+encodeURIComponent(row.username):"/connect",
          image:row.avatar_url,
        })),
        companies:companies.rows.map((row:any)=>({
          id:row.id,type:"company",title:row.company_name,
          description:[row.industry,row.city,row.country].filter(Boolean).join(" · ")||row.description,
          href:"/companies/"+row.id,image:row.logo_url,
        })),
        products:products.rows.map((row:any)=>({
          id:row.id,type:"product",title:row.name,
          description:row.company_name+" · "+(row.category||"Product")+(row.price!==null?" · "+row.currency+" "+row.price:""),
          href:"/market",image:null,
        })),
        feed:posts.rows.map((row:any)=>({
          id:row.id,type:"feed",title:row.title||"Business update",
          description:(row.publisher_name||"BLINK Member")+" · "+String(row.content||"").slice(0,180),
          href:"/feed",image:null,
        })),
        circles:circles.rows.map((row:any)=>({
          id:row.id,type:"circle",title:row.name,
          description:(row.visibility==="private"?"Private":"Public")+" · "+row.member_count+" members · "+row.description,
          href:"/circle",image:null,
        })),
        projects:projects.rows.map((row:any)=>({
          id:row.id,type:"project",title:row.name,
          description:row.hub_name+" · "+row.status+" · "+row.description,
          href:"/hub",image:null,
        })),
      },
    });
  } catch(error) {
    console.error("GET /api/search:",error);
    return NextResponse.json({error:"Search is temporarily unavailable."},{status:500});
  }
}
