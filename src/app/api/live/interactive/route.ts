import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function viewer() {
  const session = await auth();
  const id = Number(session?.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
const uuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

export async function GET(request: NextRequest) {
  const userId = await viewer();
  if (!userId) return NextResponse.json({ error: "Silakan login." }, { status: 401 });
  const roomId = request.nextUrl.searchParams.get("roomId");
  if (!uuid(roomId)) return NextResponse.json({ error: "Room tidak valid." }, { status: 400 });
  try {
    const activeRoom = await db.query("SELECT id FROM blin9_live_rooms WHERE id=$1 AND status='live' LIMIT 1", [roomId]);
    if (!activeRoom.rows[0]) return NextResponse.json({ error: "Siaran sudah berakhir." }, { status: 404 });
    const [polls, questions, goal] = await Promise.all([
      db.query(`SELECT p.id, p.question, p.options, p.is_active, p.created_at,
          (SELECT COUNT(*)::int FROM blin9_live_poll_votes v WHERE v.poll_id=p.id) AS total_votes,
          (SELECT COALESCE(json_agg(COALESCE(counts.vote_count,0) ORDER BY opt.ordinality), '[]'::json)
             FROM jsonb_array_elements(p.options) WITH ORDINALITY AS opt(value, ordinality)
             LEFT JOIN (SELECT option_index, COUNT(*)::int AS vote_count FROM blin9_live_poll_votes WHERE poll_id=p.id GROUP BY option_index) counts
               ON counts.option_index = opt.ordinality - 1) AS vote_counts,
          EXISTS(SELECT 1 FROM blin9_live_poll_votes v WHERE v.poll_id=p.id AND v.user_id=$2) AS viewer_voted,
          (SELECT option_index FROM blin9_live_poll_votes v WHERE v.poll_id=p.id AND v.user_id=$2 LIMIT 1) AS viewer_choice
        FROM blin9_live_polls p WHERE p.room_id=$1 AND p.is_active=true ORDER BY p.created_at DESC LIMIT 1`, [roomId,userId]),
      db.query(`SELECT q.id, q.question, q.is_answered, q.created_at,
          COALESCE(NULLIF(pp.full_name,''),u.name,'BLIN9 Member') AS author_name
        FROM blin9_live_questions q JOIN users u ON u.id=q.user_id
        LEFT JOIN personal_profiles pp ON pp.user_id=q.user_id
        WHERE q.room_id=$1 ORDER BY q.created_at DESC LIMIT 20`, [roomId]),
      db.query(`SELECT r.gift_goal_points, COALESCE(SUM(e.points),0)::int AS raised FROM blin9_live_rooms r LEFT JOIN blin9_live_events e ON e.room_id=r.id AND e.event_type='gift' WHERE r.id=$1 GROUP BY r.gift_goal_points`,[roomId]),
    ]);
    return NextResponse.json({ poll: polls.rows[0] || null, questions: questions.rows, giftGoal: { target: Number(goal.rows[0]?.gift_goal_points || 1000), raised: Number(goal.rows[0]?.raised || 0) } }, { headers: { "Cache-Control":"no-store" } });
  } catch (error) {
    console.error("GET /api/live/interactive:", error);
    return NextResponse.json({ error: "Interaksi Live belum tersedia. Pastikan migrasi Preview sudah dijalankan." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const userId = await viewer();
  if (!userId) return NextResponse.json({ error: "Silakan login." }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || !uuid(body.roomId)) return NextResponse.json({ error: "Room tidak valid." }, { status: 400 });
  try {
    const roomResult = await db.query("SELECT id,host_id FROM blin9_live_rooms WHERE id=$1 AND status='live' LIMIT 1",[body.roomId]);
    const room = roomResult.rows[0];
    if (!room) return NextResponse.json({ error: "Live sudah berakhir." }, { status: 404 });
    if (body.action === "set-goal") {
      if (Number(room.host_id) !== userId) return NextResponse.json({ error: "Hanya host yang dapat mengatur target gift." }, { status: 403 });
      const target = Number(body.target);
      if (!Number.isInteger(target) || target < 100 || target > 10000000) return NextResponse.json({ error: "Target harus 100 sampai 10.000.000 poin." }, { status: 400 });
      await db.query("UPDATE blin9_live_rooms SET gift_goal_points=$1 WHERE id=$2", [target, body.roomId]);
      return NextResponse.json({ success: true, target });
    }
    if (body.action === "create-poll") {
      if (Number(room.host_id) !== userId) return NextResponse.json({ error: "Hanya host yang dapat membuat polling." }, { status: 403 });
      const question = typeof body.question === "string" ? body.question.trim().slice(0,240) : "";
      const options = Array.isArray(body.options) ? body.options.map((x: unknown) => typeof x === "string" ? x.trim().slice(0,80) : "").filter(Boolean).slice(0,6) : [];
      if (!question || options.length < 2) return NextResponse.json({ error: "Isi pertanyaan dan minimal dua pilihan." }, { status: 400 });
      await db.query("UPDATE blin9_live_polls SET is_active=false, ended_at=NOW() WHERE room_id=$1 AND is_active=true",[body.roomId]);
      const saved = await db.query("INSERT INTO blin9_live_polls(room_id,host_id,question,options) VALUES($1,$2,$3,$4::jsonb) RETURNING id",[body.roomId,userId,question,JSON.stringify(options)]);
      return NextResponse.json({ success:true, pollId:saved.rows[0].id },{status:201});
    }
    if (body.action === "vote") {
      const option = Number(body.optionIndex);
      if (!uuid(body.pollId) || !Number.isInteger(option) || option < 0 || option > 5) return NextResponse.json({ error:"Pilihan tidak valid."},{status:400});
      const result = await db.query(`INSERT INTO blin9_live_poll_votes(poll_id,user_id,option_index)
        SELECT id,$2,$3 FROM blin9_live_polls WHERE id=$1 AND room_id=$4 AND is_active=true AND $3 < jsonb_array_length(options)
        ON CONFLICT(poll_id,user_id) DO NOTHING RETURNING poll_id`,[body.pollId,userId,option,body.roomId]);
      if (!result.rows[0]) return NextResponse.json({ error:"Kamu sudah memilih atau polling sudah ditutup."},{status:409});
      return NextResponse.json({success:true});
    }
    if (body.action === "ask") {
      const question = typeof body.question === "string" ? body.question.trim().slice(0,500) : "";
      if (!question) return NextResponse.json({error:"Pertanyaan tidak boleh kosong."},{status:400});
      const saved = await db.query("INSERT INTO blin9_live_questions(room_id,user_id,question) VALUES($1,$2,$3) RETURNING id,question,created_at",[body.roomId,userId,question]);
      return NextResponse.json({success:true,question:saved.rows[0]},{status:201});
    }
    if (body.action === "answer" && Number(room.host_id) === userId && uuid(body.questionId)) {
      const answered = await db.query("UPDATE blin9_live_questions SET is_answered=true WHERE id=$1 AND room_id=$2 RETURNING id",[body.questionId,body.roomId]);
      if (!answered.rows[0]) return NextResponse.json({error:"Pertanyaan tidak ditemukan."},{status:404});
      return NextResponse.json({success:true});
    }
    return NextResponse.json({error:"Aksi tidak dikenal."},{status:400});
  } catch (error) {
    console.error("POST /api/live/interactive:",error);
    return NextResponse.json({error:"Interaksi gagal disimpan. Pastikan migrasi Preview sudah dijalankan."},{status:503});
  }
}
