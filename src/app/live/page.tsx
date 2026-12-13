"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LiveKitRoom, VideoConference, RoomAudioRenderer } from "@livekit/components-react";
import "@livekit/components-styles";
import Link from "next/link";

type LiveRoom = {
  id: string;
  title: string;
  room_name?: string;
  host_name: string;
  host_avatar?: string | null;
  created_at?: string;
};

type Session = {
  room: { id: string; title: string; host_name?: string };
  serverUrl: string;
  token: string;
};

export default function LivePage() {
  const [rooms, setRooms] = useState<LiveRoom[]>([]);
  const [title, setTitle] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const autoJoinAttempted = useRef(false);

  const loadRooms = useCallback(async () => {
    try {
      const response = await fetch("/api/live", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Tidak dapat memuat Live.");
      setRooms(data.rooms || []);
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Tidak dapat memuat Live.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRooms();
    const timer = window.setInterval(() => void loadRooms(), 30000);
    return () => window.clearInterval(timer);
  }, [loadRooms]);

  async function perform(action: "start" | "join" | "end", id?: string) {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action, id, title }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Live tidak dapat diproses.");
      if (action === "end") {
        setSession(null);
        setIsHost(false);
        await loadRooms();
      } else {
        setSession(data);
        setIsHost(action === "start");
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Live tidak dapat diproses.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (autoJoinAttempted.current) return;
    const roomId = new URLSearchParams(window.location.search).get("room");
    if (!roomId) return;
    autoJoinAttempted.current = true;
    void perform("join", roomId);
  }, []);

  async function activateHostBroadcast(roomId: string) {
    try {
      const response = await fetch("/api/live", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ action: "activate", id: roomId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Tidak dapat mengaktifkan siaran.");
      setNotice("Siaran Anda sekarang tampil di Feed dan daftar Live.");
      await loadRooms();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Tidak dapat mengaktifkan siaran.");
    }
  }

  if (session) {
    return (
      <main className="min-h-screen bg-[#070b14] px-3 py-4 text-white sm:px-6">
        <div className="mx-auto max-w-[1500px]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-300">BLIN9 • LIVE NOW</p>
              <h1 className="mt-1 text-xl font-bold sm:text-2xl">{session.room.title}</h1>
            </div>
            <button disabled={busy} onClick={() => isHost ? void perform("end", session.room.id) : setSession(null)} className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold disabled:opacity-50">
              {isHost ? "Akhiri siaran" : "Keluar dari Live"}
            </button>
          </div>
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0c1422]">
            <LiveKitRoom
              video={isHost}
              audio={isHost}
              token={session.token}
              serverUrl={session.serverUrl}
              connect
              options={{ adaptiveStream: true, dynacast: true }}
              onConnected={() => { if (isHost) void activateHostBroadcast(session.room.id); }}
              onDisconnected={() => {
                if (isHost) {
                  void fetch("/api/live", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "same-origin",
                    body: JSON.stringify({ action: "end", id: session.room.id }),
                  });
                }
                setSession(null);
                setIsHost(false);
                void loadRooms();
              }}
              data-lk-theme="default"
              style={{ height: "min(78vh, 860px)", minHeight: "420px" }}
            >
              <VideoConference />
              <RoomAudioRenderer />
            </LiveKitRoom>
          </div>
          <p className="mt-3 text-xs text-slate-400">{isHost ? "Kamera dan mikrofon host aktif sesuai izin perangkat." : "Anda bergabung sebagai penonton. Video dan audio diterima melalui LiveKit."}</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#070b14] px-3 pb-12 pt-5 text-white sm:px-6 sm:pt-8">
      <div className="mx-auto max-w-[1500px]">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/feed" className="text-xs font-semibold text-blue-300 hover:text-white">← Kembali ke Feed</Link>
            <p className="mt-3 text-xs font-bold uppercase tracking-[0.24em] text-blue-300">BLIN9 • CREATOR LIVE</p>
            <h1 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">Live sekarang</h1>
            <p className="mt-2 max-w-xl text-sm text-slate-400">Temukan siaran kreator atau mulai siaran langsung dengan komunitas.</p>
          </div>
          <button onClick={() => void loadRooms()} className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold">Refresh</button>
        </header>

        <section className="mb-8 rounded-2xl border border-blue-300/20 bg-gradient-to-br from-[#112542] to-[#0c1422] p-4 sm:p-6">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-200">Judul siaran</span>
              <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="Contoh: Ngobrol bareng komunitas" className="min-h-12 w-full rounded-xl border border-white/15 bg-black/25 px-4 text-sm outline-none focus:border-blue-400" />
            </label>
            <button disabled={busy || !title.trim()} onClick={() => void perform("start")} className="min-h-12 rounded-xl bg-blue-600 px-6 text-sm font-bold shadow-lg shadow-blue-950/40 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? "Menyiapkan..." : "＋ Mulai Live"}
            </button>
          </div>
          <p className="mt-3 text-xs text-slate-400">Siaran hanya dimulai setelah host memberi izin kamera dan mikrofon.</p>
        </section>

        {notice && <div role="status" className="mb-5 rounded-xl border border-amber-300/25 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">{notice}</div>}

        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Siaran yang sedang berlangsung</h2>
          <span className="text-xs text-slate-400">{rooms.length} Live</span>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-sm text-slate-400">Memuat daftar Live…</div>
        ) : rooms.length ? (
          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 sm:gap-4">
            {rooms.map((room) => (
              <article key={room.id} className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#101b2c] shadow-lg shadow-black/20">
                <div className="relative flex aspect-video items-center justify-center bg-gradient-to-br from-[#18345a] to-[#080e19]">
                  <span className="rounded-full border border-red-300/30 bg-red-500/15 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-red-200">● Live</span>
                </div>
                <div className="p-3">
                  <h3 className="line-clamp-2 min-h-10 text-sm font-bold leading-5">{room.title}</h3>
                  <div className="mt-2 flex items-center gap-2">
                    {room.host_avatar ? <img src={room.host_avatar} alt="" className="h-7 w-7 rounded-full object-cover" /> : <span className="grid h-7 w-7 place-items-center rounded-full bg-blue-500/20 text-xs font-bold text-blue-100">{room.host_name?.slice(0, 1).toUpperCase() || "B"}</span>}
                    <span className="min-w-0 truncate text-xs text-slate-300">{room.host_name}</span>
                  </div>
                  <button disabled={busy} onClick={() => void perform("join", room.id)} className="mt-3 min-h-10 w-full rounded-lg border border-blue-300/25 bg-blue-500/10 text-xs font-bold text-blue-100 hover:bg-blue-500/20 disabled:opacity-50">Tonton Live</button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.025] px-5 py-14 text-center">
            <div className="text-3xl">◉</div>
            <h3 className="mt-3 font-bold">Belum ada siaran aktif</h3>
            <p className="mt-1 text-sm text-slate-400">Saat kreator mulai Live, siarannya akan tampil di sini.</p>
          </div>
        )}
      </div>
    </main>
  );
}
