import { NextRequest,NextResponse } from "next/server";
import { auth } from "@/lib/auth";import { db } from "@/lib/db";
export const runtime="nodejs";
async function uid(){const s=await auth();const n=Number(s?.user?.id);return Number.isSafeInteger(n)&&n>0?n:null;}
const str=(v:unknown,n=2000)=>typeof v==="string"?v.trim().slice(0,n):"";
async function member(hubId:string,user:number){const r=await db.query("SELECT role FROM blink_hub_members WHERE hub_id=$1 AND user_id=$2",[hubId,user]);return r.rows[0]||null;}
export async function GET(req:NextRequest){
 const user=await uid();if(!user)return NextResponse.json({error:"Authentication required."},{status:401});
 const hubId=req.nextUrl.searchParams.get("hubId");
 const projectId=req.nextUrl.searchParams.get("projectId");
 try{
  if(projectId){const r=await db.query(`SELECT t.* FROM blink_hub_tasks t JOIN blink_hub_projects p ON p.id=t.project_id JOIN blink_hub_members m ON m.hub_id=p.hub_id WHERE p.id=$1 AND m.user_id=$2 ORDER BY t.created_at DESC`,[projectId,user]);return NextResponse.json({tasks:r.rows});}
  if(hubId){const m=await member(hubId,user);if(!m)return NextResponse.json({error:"Hub access denied."},{status:403});const projects=await db.query(`SELECT p.*, (SELECT COUNT(*)::int FROM blink_hub_tasks t WHERE t.project_id=p.id) AS task_count FROM blink_hub_projects p WHERE p.hub_id=$1 ORDER BY p.updated_at DESC`,[hubId]);return NextResponse.json({projects:projects.rows,role:m.role});}
  const r=await db.query(`SELECT h.*,m.role,(SELECT COUNT(*)::int FROM blink_hub_members x WHERE x.hub_id=h.id) AS member_count FROM blink_hubs h JOIN blink_hub_members m ON m.hub_id=h.id WHERE m.user_id=$1 ORDER BY h.updated_at DESC`,[user]);return NextResponse.json({hubs:r.rows});
 }catch(e){console.error("GET hub",e);return NextResponse.json({error:"Unable to load Hub. Apply the Circle/Hub/Market migration first."},{status:500});}
}
export async function POST(req:NextRequest){
 const user=await uid();if(!user)return NextResponse.json({error:"Authentication required."},{status:401});
 const b=await req.json().catch(()=>null);if(!b)return NextResponse.json({error:"Invalid request."},{status:400});
 const action=str(b.action,24);
 try{
  if(action==="createHub"){const name=str(b.name,120);if(name.length<3)return NextResponse.json({error:"Hub name is required."},{status:400});const c=await db.connect();try{await c.query("BEGIN");const r=await c.query("INSERT INTO blink_hubs(name,description,owner_id) VALUES($1,$2,$3) RETURNING *",[name,str(b.description),user]);await c.query("INSERT INTO blink_hub_members(hub_id,user_id,role) VALUES($1,$2,'owner')",[r.rows[0].id,user]);await c.query("COMMIT");return NextResponse.json({hub:r.rows[0]},{status:201});}catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}}
  if(action==="createProject"){const hubId=str(b.hubId,64),name=str(b.name,160);if(!name)return NextResponse.json({error:"Project name is required."},{status:400});if(!await member(hubId,user))return NextResponse.json({error:"Hub access denied."},{status:403});const r=await db.query("INSERT INTO blink_hub_projects(hub_id,name,description,created_by,due_at) VALUES($1,$2,$3,$4,$5) RETURNING *",[hubId,name,str(b.description),user,b.dueAt||null]);return NextResponse.json({project:r.rows[0]},{status:201});}
  if(action==="createTask"){const projectId=str(b.projectId,64),title=str(b.title,180);if(!title)return NextResponse.json({error:"Task title is required."},{status:400});const p=await db.query("SELECT hub_id FROM blink_hub_projects WHERE id=$1",[projectId]);if(!p.rows[0]||!await member(p.rows[0].hub_id,user))return NextResponse.json({error:"Hub access denied."},{status:403});const r=await db.query("INSERT INTO blink_hub_tasks(project_id,title,description,created_by,assignee_id,due_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",[projectId,title,str(b.description),user,b.assigneeId||null,b.dueAt||null]);return NextResponse.json({task:r.rows[0]},{status:201});}
  return NextResponse.json({error:"Unknown Hub action."},{status:400});
 }catch(e){console.error("POST hub",e);return NextResponse.json({error:"Hub action failed. Check database migration and permissions."},{status:500});}
}
export async function PATCH(req:NextRequest){
 const user=await uid();if(!user)return NextResponse.json({error:"Authentication required."},{status:401});const b=await req.json().catch(()=>null);const taskId=str(b?.taskId,64),status=str(b?.status,20);if(!taskId||!["todo","in_progress","done"].includes(status))return NextResponse.json({error:"Invalid task update."},{status:400});
 try{const r=await db.query(`UPDATE blink_hub_tasks t SET status=$2,updated_at=NOW() FROM blink_hub_projects p,blink_hub_members m WHERE t.project_id=p.id AND p.hub_id=m.hub_id AND m.user_id=$3 AND t.id=$1 RETURNING t.*`,[taskId,status,user]);if(!r.rows[0])return NextResponse.json({error:"Task not found or access denied."},{status:404});return NextResponse.json({task:r.rows[0]});}catch(e){console.error(e);return NextResponse.json({error:"Unable to update task."},{status:500});}
}
