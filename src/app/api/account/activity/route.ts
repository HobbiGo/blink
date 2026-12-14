import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
 const session=await auth(); const userId=Number(session?.user?.id);
 if(!Number.isSafeInteger(userId)||userId<=0) return NextResponse.json({error:"Silakan login."},{status:401});
 try {
  const [following,loved,giftsSent,giftsReceived]=await Promise.all([
   db.query(`SELECT f.target_user_id AS user_id,COALESCE(NULLIF(p.full_name,''),u.name,'BLIN9 Member') AS name,p.avatar_url,f.created_at
    FROM feed_follows f JOIN users u ON u.id=f.target_user_id LEFT JOIN personal_profiles p ON p.user_id=f.target_user_id
    WHERE f.follower_user_id=$1 AND f.target_type='personal' ORDER BY f.created_at DESC LIMIT 50`,[userId]),
   db.query(`SELECT l.post_id,p.title,p.content,l.created_at,COALESCE(NULLIF(pp.full_name,''),u.name,'BLIN9 Member') AS creator_name
    FROM feed_likes l JOIN feed_posts p ON p.id=l.post_id JOIN users u ON u.id=p.author_id LEFT JOIN personal_profiles pp ON pp.user_id=p.author_id
    WHERE l.user_id=$1 ORDER BY l.created_at DESC LIMIT 50`,[userId]),
   db.query(`SELECT e.id,e.gift_label,e.points,e.created_at,r.title AS live_title,COALESCE(NULLIF(pp.full_name,''),u.name,'BLIN9 Creator') AS creator_name
    FROM blin9_live_events e JOIN blin9_live_rooms r ON r.id=e.room_id JOIN users u ON u.id=r.host_id LEFT JOIN personal_profiles pp ON pp.user_id=r.host_id
    WHERE e.user_id=$1 AND e.event_type='gift' ORDER BY e.created_at DESC LIMIT 50`,[userId]),
   db.query(`SELECT e.id,e.gift_label,e.points,e.created_at,r.title AS live_title,COALESCE(NULLIF(pp.full_name,''),u.name,'BLIN9 Member') AS sender_name
    FROM blin9_live_events e JOIN blin9_live_rooms r ON r.id=e.room_id JOIN users u ON u.id=e.user_id LEFT JOIN personal_profiles pp ON pp.user_id=e.user_id
    WHERE r.host_id=$1 AND e.event_type='gift' ORDER BY e.created_at DESC LIMIT 50`,[userId])
  ]);
  return NextResponse.json({following:following.rows,loved:loved.rows,giftsSent:giftsSent.rows,giftsReceived:giftsReceived.rows},{headers:{"Cache-Control":"no-store"}});
 } catch(error){console.error("GET /api/account/activity:",error);return NextResponse.json({error:"Riwayat akun belum tersedia."},{status:503});}
}
