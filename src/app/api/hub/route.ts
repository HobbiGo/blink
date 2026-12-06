import { NextRequest,NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
export const runtime="nodejs";
async function uid(){const s=await auth();const n=Number(s?.user?.id);return Number.isSafeInteger(n)&&n>0?n:null;}
const str=(v:unknown,n=2000)=>typeof v==="string"?v.trim().slice(0,n):"";
async function member(hubId:string,user:number){const r=await db.query("SELECT role FROM blink_hub_members WHERE hub_id=$1 AND user_id=$2",[hubId,user]);return r.rows[0]||null;}

async function notifyHubUser(recipientId: number, actorId: number, eventType: string, title: string, body: string, entityId: string) {
 try {
  if (!Number.isSafeInteger(recipientId) || recipientId <= 0 || recipientId === actorId) return;
  await createNotification({
   recipientId, actorId, eventType, title, body,
   actionUrl: "/hub",
   entityType: "hub_task",
   entityId,
   idempotencyKey: "hub-task:" + entityId + ":" + eventType + ":" + recipientId
  });
 } catch(error) {
  console.error("Hub task notification:", error);
 }
}

export async function GET(req:NextRequest){
 const user=await uid();if(!user)return NextResponse.json({error:"Authentication required."},{status:401});
 const hubId=req.nextUrl.searchParams.get("hubId");
 const projectId=req.nextUrl.searchParams.get("projectId");
 const view=req.nextUrl.searchParams.get("view");
 try{
  if(view==="invitations"){
   const r=await db.query(
    `SELECT i.id,i.hub_id,i.status,i.created_at,h.name AS hub_name,
            COALESCE(pp.full_name,u.name,'BLINK Member') AS inviter_name
     FROM blink_hub_invitations i
     JOIN blink_hubs h ON h.id=i.hub_id
     JOIN users u ON u.id=i.inviter_id
     LEFT JOIN personal_profiles pp ON pp.user_id=i.inviter_id
     WHERE i.invitee_id=$1 AND i.status='pending'
     ORDER BY i.created_at DESC LIMIT 50`,
    [user]
   );
   return NextResponse.json({invitations:r.rows});
  }
  if(projectId){
   const r=await db.query(
    `SELECT t.*, COALESCE(u.name, pp.full_name, 'BLINK Member') AS assignee_name,
            (m.role IN ('owner','admin') OR t.assignee_id = $2 OR t.created_by = $2) AS can_update
     FROM blink_hub_tasks t
     JOIN blink_hub_projects p ON p.id=t.project_id
     JOIN blink_hub_members m ON m.hub_id=p.hub_id AND m.user_id=$2
     LEFT JOIN users u ON u.id=t.assignee_id
     LEFT JOIN personal_profiles pp ON pp.user_id=t.assignee_id
     WHERE p.id=$1
     ORDER BY t.created_at DESC`,
    [projectId,user]
   );
   return NextResponse.json({tasks:r.rows});
  }
  if(hubId){
   const m=await member(hubId,user);
   if(!m)return NextResponse.json({error:"Hub access denied."},{status:403});
   const [projects,members,outgoingInvitations]=await Promise.all([
    db.query(
     `SELECT p.*, (SELECT COUNT(*)::int FROM blink_hub_tasks t WHERE t.project_id=p.id) AS task_count
      FROM blink_hub_projects p WHERE p.hub_id=$1 ORDER BY p.updated_at DESC`,
     [hubId]
    ),
    db.query(
     `SELECT hm.user_id,hm.role,COALESCE(pp.full_name,u.name,'BLINK Member') AS display_name,pp.username
      FROM blink_hub_members hm
      JOIN users u ON u.id=hm.user_id
      LEFT JOIN personal_profiles pp ON pp.user_id=hm.user_id
      WHERE hm.hub_id=$1 ORDER BY CASE hm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,hm.created_at ASC`,
     [hubId]
    ),
    ["owner","admin"].includes(m.role)
     ? db.query(
        `SELECT i.id,i.invitee_id,COALESCE(pp.full_name,u.name,'BLINK Member') AS invitee_name,
                pp.username,i.created_at
         FROM blink_hub_invitations i
         JOIN users u ON u.id=i.invitee_id
         LEFT JOIN personal_profiles pp ON pp.user_id=i.invitee_id
         WHERE i.hub_id=$1 AND i.status='pending'
         ORDER BY i.created_at DESC`,
        [hubId]
       )
     : Promise.resolve({rows:[]})
   ]);
   return NextResponse.json({projects:projects.rows,members:members.rows,outgoingInvitations:outgoingInvitations.rows,role:m.role});
  }
  const r=await db.query(`SELECT h.*,m.role,(SELECT COUNT(*)::int FROM blink_hub_members x WHERE x.hub_id=h.id) AS member_count FROM blink_hubs h JOIN blink_hub_members m ON m.hub_id=h.id WHERE m.user_id=$1 ORDER BY h.updated_at DESC`,[user]);return NextResponse.json({hubs:r.rows});
 }catch(e){console.error("GET hub",e);return NextResponse.json({error:"Unable to load Hub. Apply the Circle/Hub/Market migration first."},{status:500});}
}
export async function POST(req:NextRequest){
 const user=await uid();if(!user)return NextResponse.json({error:"Authentication required."},{status:401});
 const b=await req.json().catch(()=>null);if(!b)return NextResponse.json({error:"Invalid request."},{status:400});
 const action=str(b.action,24);
 try{
  if(action==="inviteMember"){
   const hubId=str(b.hubId,64),username=str(b.username,30).toLowerCase();
   if(!/^[0-9a-f-]{36}$/i.test(hubId)||! /^[a-z0-9_]{3,30}$/.test(username)){
    return NextResponse.json({error:"Enter a valid Hub and BLINK username."},{status:400});
   }
   const inviterMembership=await member(hubId,user);
   if(!inviterMembership||!["owner","admin"].includes(inviterMembership.role)){
    return NextResponse.json({error:"Only a Hub owner/admin can invite members."},{status:403});
   }
   const target=await db.query("SELECT user_id FROM personal_profiles WHERE LOWER(username)=$1 LIMIT 1",[username]);
   const inviteeId=target.rows[0]?.user_id;
   if(!inviteeId)return NextResponse.json({error:"BLINK username not found."},{status:404});
   if(inviteeId===user)return NextResponse.json({error:"You are already a member of this Hub."},{status:400});
   if(await member(hubId,inviteeId))return NextResponse.json({error:"This user is already a Hub member."},{status:409});

   const invitation=await db.query(
    `INSERT INTO blink_hub_invitations(hub_id,inviter_id,invitee_id,status)
     VALUES($1,$2,$3,'pending')
     ON CONFLICT(hub_id,invitee_id)
     DO UPDATE SET inviter_id=EXCLUDED.inviter_id,status='pending',
                   created_at=NOW(),responded_at=NULL
     WHERE blink_hub_invitations.status IN ('declined','cancelled')
     RETURNING id`,
    [hubId,user,inviteeId]
   );
   if(!invitation.rows[0])return NextResponse.json({error:"An invitation is already pending or this user was already invited."},{status:409});

   try{
    const hub=await db.query("SELECT name FROM blink_hubs WHERE id=$1",[hubId]);
    await createNotification({
     recipientId:inviteeId,actorId:user,eventType:"hub.invitation_received",
     title:"Hub workspace invitation",
     body:"You have been invited to join "+(hub.rows[0]?.name||"a BLINK Hub")+".",
     actionUrl:"/hub?view=invitations",entityType:"hub_invitation",
     entityId:invitation.rows[0].id,idempotencyKey:"hub-invite:"+invitation.rows[0].id
    });
   }catch(notificationError){console.error("Hub invitation notification:",notificationError);}
   return NextResponse.json({success:true,invitationId:invitation.rows[0].id},{status:201});
  }
  if(action==="createHub"){const name=str(b.name,120);if(name.length<3)return NextResponse.json({error:"Hub name is required."},{status:400});const c=await db.connect();try{await c.query("BEGIN");const r=await c.query("INSERT INTO blink_hubs(name,description,owner_id) VALUES($1,$2,$3) RETURNING *",[name,str(b.description),user]);await c.query("INSERT INTO blink_hub_members(hub_id,user_id,role) VALUES($1,$2,'owner')",[r.rows[0].id,user]);await c.query("COMMIT");return NextResponse.json({hub:r.rows[0]},{status:201});}catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}}
  if(action==="createProject"){const hubId=str(b.hubId,64),name=str(b.name,160);if(!name)return NextResponse.json({error:"Project name is required."},{status:400});if(!await member(hubId,user))return NextResponse.json({error:"Hub access denied."},{status:403});const r=await db.query("INSERT INTO blink_hub_projects(hub_id,name,description,created_by,due_at) VALUES($1,$2,$3,$4,$5) RETURNING *",[hubId,name,str(b.description),user,b.dueAt||null]);return NextResponse.json({project:r.rows[0]},{status:201});}
  if(action==="createTask"){
   const projectId=str(b.projectId,64),title=str(b.title,180);
   if(!title)return NextResponse.json({error:"Task title is required."},{status:400});
   const p=await db.query("SELECT hub_id FROM blink_hub_projects WHERE id=$1",[projectId]);
   if(!p.rows[0])return NextResponse.json({error:"Project not found."},{status:404});
   const membership=await member(p.rows[0].hub_id,user);
   if(!membership)return NextResponse.json({error:"Hub access denied."},{status:403});
   const assigneeId=b.assigneeId===null||b.assigneeId===undefined||b.assigneeId===""?null:Number(b.assigneeId);
   if(assigneeId!==null){
    if(!["owner","admin"].includes(membership.role))return NextResponse.json({error:"Only a Hub owner/admin can assign tasks."},{status:403});
    if(!Number.isSafeInteger(assigneeId)||assigneeId<=0)return NextResponse.json({error:"Invalid task assignee."},{status:400});
    const assignee=await member(p.rows[0].hub_id,assigneeId);
    if(!assignee)return NextResponse.json({error:"Tasks can only be assigned to a member of this Hub."},{status:400});
   }
   const dueAt=b.dueAt?new Date(b.dueAt):null;
   if(dueAt&&Number.isNaN(dueAt.getTime()))return NextResponse.json({error:"Invalid task due date."},{status:400});
   const r=await db.query(
    "INSERT INTO blink_hub_tasks(project_id,title,description,created_by,assignee_id,due_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
    [projectId,title,str(b.description),user,assigneeId,dueAt]
   );
   if(assigneeId!==null) {
    await notifyHubUser(
     assigneeId,user,"hub.task_assigned","New task assigned",
     "You were assigned a task: "+title,r.rows[0].id
    );
   }
   return NextResponse.json({task:r.rows[0]},{status:201});
  }
  return NextResponse.json({error:"Unknown Hub action."},{status:400});
 }catch(e){console.error("POST hub",e);return NextResponse.json({error:"Hub action failed. Check database migration and permissions."},{status:500});}
}
export async function PATCH(req:NextRequest){
 const user=await uid();
 if(!user)return NextResponse.json({error:"Authentication required."},{status:401});
 const b=await req.json().catch(()=>null);

 if(b?.action==="cancelInvitation"){
  const invitationId=str(b.invitationId,36);
  if(!/^[0-9a-f-]{36}$/i.test(invitationId))return NextResponse.json({error:"Invalid invitation ID."},{status:400});
  const result=await db.query(
   `UPDATE blink_hub_invitations i
    SET status='cancelled',responded_at=NOW()
    FROM blink_hub_members m
    WHERE i.id=$1 AND m.hub_id=i.hub_id AND m.user_id=$2
      AND m.role IN ('owner','admin') AND i.status='pending'
    RETURNING i.id`,
   [invitationId,user]
  );
  if(!result.rows[0])return NextResponse.json({error:"Pending invitation not found or access denied."},{status:404});
  return NextResponse.json({success:true});
 }

 if(b?.action==="removeMember"){
  const hubId=str(b.hubId,36),targetUserId=Number(b.userId);
  if(!/^[0-9a-f-]{36}$/i.test(hubId)||!Number.isSafeInteger(targetUserId)||targetUserId<=0||targetUserId===user){
   return NextResponse.json({error:"Invalid Hub member."},{status:400});
  }
  const role=await member(hubId,user);
  if(!role||!["owner","admin"].includes(role.role))return NextResponse.json({error:"Only a Hub owner/admin can remove members."},{status:403});
  const targetRole=await member(hubId,targetUserId);
  if(!targetRole||targetRole.role==="owner")return NextResponse.json({error:"Member not found or the workspace owner cannot be removed."},{status:404});
  const client=await db.connect();
  try{
   await client.query("BEGIN");
   await client.query(
    `UPDATE blink_hub_tasks
     SET assignee_id=NULL,updated_at=NOW()
     WHERE assignee_id=$2
       AND project_id IN (SELECT id FROM blink_hub_projects WHERE hub_id=$1)`,
    [hubId,targetUserId]
   );
   await client.query("DELETE FROM blink_hub_members WHERE hub_id=$1 AND user_id=$2",[hubId,targetUserId]);
   await client.query(
    "UPDATE blink_hub_invitations SET status='cancelled',responded_at=NOW() WHERE hub_id=$1 AND invitee_id=$2 AND status='pending'",
    [hubId,targetUserId]
   );
   await client.query("COMMIT");
   return NextResponse.json({success:true});
  }catch(error){
   await client.query("ROLLBACK");
   throw error;
  }finally{client.release();}
 }

 if(b?.action==="respondInvitation"){
  const invitationId=str(b.invitationId,36),decision=str(b.decision,12);
  if(!/^[0-9a-f-]{36}$/i.test(invitationId)||!["accept","decline"].includes(decision)){
   return NextResponse.json({error:"Invalid Hub invitation response."},{status:400});
  }
  const client=await db.connect();
  try{
   await client.query("BEGIN");
   const invitation=await client.query(
    `SELECT i.id,i.hub_id,i.inviter_id,i.status,h.name
     FROM blink_hub_invitations i
     JOIN blink_hubs h ON h.id=i.hub_id
     WHERE i.id=$1 AND i.invitee_id=$2
     FOR UPDATE OF i`,
    [invitationId,user]
   );
   const row=invitation.rows[0];
   if(!row||row.status!=="pending"){
    await client.query("ROLLBACK");
    return NextResponse.json({error:"Pending Hub invitation not found."},{status:404});
   }
   if(decision==="accept"){
    await client.query(
     "INSERT INTO blink_hub_members(hub_id,user_id,role) VALUES($1,$2,'member') ON CONFLICT(hub_id,user_id) DO NOTHING",
     [row.hub_id,user]
    );
   }
   await client.query(
    "UPDATE blink_hub_invitations SET status=$2,responded_at=NOW() WHERE id=$1",
    [invitationId,decision==="accept"?"accepted":"declined"]
   );
   await client.query("COMMIT");
   try{
    await createNotification({
     recipientId:row.inviter_id,actorId:user,
     eventType:decision==="accept"?"hub.invitation_accepted":"hub.invitation_declined",
     title:decision==="accept"?"Hub invitation accepted":"Hub invitation declined",
     body:decision==="accept"?"Your Hub invitation was accepted.":"Your Hub invitation was declined.",
     actionUrl:"/hub",entityType:"hub_invitation",entityId:invitationId,
     idempotencyKey:"hub-invite-response:"+invitationId+":"+decision
    });
   }catch(notificationError){console.error("Hub invitation response notification:",notificationError);}
   return NextResponse.json({success:true,status:decision==="accept"?"accepted":"declined"});
  }catch(error){
   await client.query("ROLLBACK");
   console.error("Hub invitation response:",error);
   return NextResponse.json({error:"Unable to respond to Hub invitation."},{status:500});
  }finally{client.release();}
 }

 if(b?.action==="leaveHub"){
  const hubId=str(b.hubId,36);
  if(!/^[0-9a-f-]{36}$/i.test(hubId))return NextResponse.json({error:"Invalid Hub workspace."},{status:400});
  const current=await member(hubId,user);
  if(!current)return NextResponse.json({error:"You are not a member of this Hub."},{status:404});
  if(current.role==="owner")return NextResponse.json({error:"The workspace owner cannot leave before transferring ownership."},{status:409});
  const client=await db.connect();
  try{
   await client.query("BEGIN");
   await client.query(
    `UPDATE blink_hub_tasks SET assignee_id=NULL,updated_at=NOW()
     WHERE assignee_id=$2 AND project_id IN (SELECT id FROM blink_hub_projects WHERE hub_id=$1)`,
    [hubId,user]
   );
   await client.query(
    "UPDATE blink_hub_invitations SET status='cancelled',responded_at=NOW() WHERE hub_id=$1 AND invitee_id=$2 AND status='pending'",
    [hubId,user]
   );
   await client.query("DELETE FROM blink_hub_members WHERE hub_id=$1 AND user_id=$2",[hubId,user]);
   await client.query("COMMIT");
   return NextResponse.json({success:true,left:true});
  }catch(error){await client.query("ROLLBACK");throw error;}
  finally{client.release();}
 }

 if(b?.action==="updateProjectStatus"){
  const projectId=str(b.projectId,36),nextStatus=str(b.status,20);
  if(!/^[0-9a-f-]{36}$/i.test(projectId)||!["active","on_hold","completed"].includes(nextStatus)){
   return NextResponse.json({error:"Invalid project status."},{status:400});
  }
  try{
   const result=await db.query(
    `UPDATE blink_hub_projects p
     SET status=$3,updated_at=NOW()
     FROM blink_hub_members m
     WHERE p.id=$1 AND m.hub_id=p.hub_id AND m.user_id=$2
       AND m.role IN ('owner','admin')
     RETURNING p.*`,
    [projectId,user,nextStatus]
   );
   if(!result.rows[0])return NextResponse.json({error:"Project not found or only Hub owners/admins can change its status."},{status:403});
   return NextResponse.json({project:result.rows[0]});
  }catch(error){
   console.error("Hub project status:",error);
   return NextResponse.json({error:"Unable to update project status."},{status:500});
  }
 }

 const taskId=str(b?.taskId,64),status=str(b?.status,20);
 if(!taskId||!["todo","in_progress","done"].includes(status))return NextResponse.json({error:"Invalid task update."},{status:400});
 try{
  const context=await db.query(
   `SELECT p.hub_id,m.role,t.assignee_id,t.created_by,t.title
    FROM blink_hub_tasks t
    JOIN blink_hub_projects p ON p.id=t.project_id
    JOIN blink_hub_members m ON m.hub_id=p.hub_id AND m.user_id=$2
    WHERE t.id=$1 LIMIT 1`,
   [taskId,user]
  );
  const row=context.rows[0];
  if(!row)return NextResponse.json({error:"Task not found or access denied."},{status:404});
  const canManage=["owner","admin"].includes(row.role);
  if(!canManage&&row.assignee_id!==user&&row.created_by!==user){
   return NextResponse.json({error:"Only the task assignee, creator or Hub admin can update this task."},{status:403});
  }

  let assigneeId: number | null | undefined;
  if(Object.prototype.hasOwnProperty.call(b,"assigneeId")){
   if(!canManage)return NextResponse.json({error:"Only a Hub owner/admin can reassign tasks."},{status:403});
   assigneeId=b.assigneeId===null||b.assigneeId===""?null:Number(b.assigneeId);
   if(assigneeId!==null){
    if(!Number.isSafeInteger(assigneeId)||assigneeId<=0)return NextResponse.json({error:"Invalid task assignee."},{status:400});
    if(!await member(row.hub_id,assigneeId))return NextResponse.json({error:"Tasks can only be assigned to a member of this Hub."},{status:400});
   }
  }

  const result=assigneeId===undefined
   ? await db.query("UPDATE blink_hub_tasks SET status=$2,updated_at=NOW() WHERE id=$1 RETURNING *",[taskId,status])
   : await db.query("UPDATE blink_hub_tasks SET status=$2,assignee_id=$3,updated_at=NOW() WHERE id=$1 RETURNING *",[taskId,status,assigneeId]);
  const task=result.rows[0];
  const notifyTarget=assigneeId!==undefined ? assigneeId : (row.assignee_id===user ? row.created_by : row.assignee_id);
  if(notifyTarget) {
   await notifyHubUser(
    Number(notifyTarget),user,"hub.task_updated","Task updated",
    "Task status changed to "+status.replace("_"," ")+": "+row.title,taskId
   );
  }
  return NextResponse.json({task});
 }catch(e){console.error("PATCH hub",e);return NextResponse.json({error:"Unable to update task."},{status:500});}
}
