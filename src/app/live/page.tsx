"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LiveKitRoom, RoomAudioRenderer, VideoTrack, useLocalParticipant, useTracks } from "@livekit/components-react";
import { Track, VideoPresets, type VideoCaptureOptions } from "livekit-client";
import { createLiveVisualProcessor, type LiveVisualProcessor } from "@/lib/live-visual-processor";
import "@livekit/components-styles";
import Link from "next/link";
import LiveGiftTray from "@/components/LiveGiftTray";
import LiveInteractivePanel from "@/components/LiveInteractivePanel";
import WatchNext from "@/components/WatchNext";
import DataSaverToggle from "@/components/DataSaverToggle";

type LiveRoom = { id: string; title: string; room_name?: string; host_name: string; host_avatar?: string | null; created_at?: string };
type Session = { room: { id: string; title: string; host_name?: string; host_id?: number }; serverUrl: string; token: string };
type ChatMessage = { id: string; message: string; sender_name: string; created_at: string };
type LiveStats = { likes: number; loves: number; gift_count: number; gift_points: number; creator_points: number; platform_points: number };
type LiveSnapshot = { chat: ChatMessage[]; stats: LiveStats; gifts: { id: string; gift_label: string; points: number; creator_points: number; sender_name: string }[]; viewerCount: number; viewers: string[]; viewerFollows?: boolean };

const emptyStats: LiveStats = { likes: 0, loves: 0, gift_count: 0, gift_points: 0, creator_points: 0, platform_points: 0 };

export default function LivePage() {
  const [rooms, setRooms] = useState<LiveRoom[]>([]);
  const [title, setTitle] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [snapshot, setSnapshot] = useState<LiveSnapshot>({ chat: [], stats: emptyStats, gifts: [], viewerCount: 0, viewers: [] });
  const [chatDraft, setChatDraft] = useState("");
  const [flash, setFlash] = useState("");
  const [followBusy, setFollowBusy] = useState(false);
  const [sendingGiftCode, setSendingGiftCode] = useState<string | null>(null);
  const autoJoinAttempted = useRef(false);
  const liveStageRef = useRef<HTMLElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(document.fullscreenElement === liveStageRef.current);
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  async function toggleLiveFullscreen() {
    try {
      if (document.fullscreenElement === liveStageRef.current) {
        await document.exitFullscreen();
      } else {
        await liveStageRef.current?.requestFullscreen();
      }
    } catch {
      setNotice("Mode layar penuh tidak didukung browser ini.");
    }
  }

  // A new processor is created per room because LiveKit destroys it on disconnect.
  const liveVisualProcessor = useMemo(
    () => createLiveVisualProcessor(),
    [session?.room.id],
  );
  const liveRoomOptions = useMemo(() => ({
    adaptiveStream: true,
    dynacast: true,
    videoCaptureDefaults: {
      resolution: VideoPresets.h1080.resolution,
      ...(liveVisualProcessor
        ? { processor: liveVisualProcessor as NonNullable<VideoCaptureOptions["processor"]> }
        : {}),
    },
    publishDefaults: { videoEncoding: VideoPresets.h1080.encoding, simulcast: true },
  }), [liveVisualProcessor]);

  const loadRooms = useCallback(async () => {
    try {
      const response = await fetch("/api/live", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Tidak dapat memuat Live.");
      setRooms(data.rooms || []);
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Tidak dapat memuat Live.");
    } finally { setLoading(false); }
  }, []);

  const loadSnapshot = useCallback(async (roomId: string) => {
    try {
      const response = await fetch(`/api/live?id=${encodeURIComponent(roomId)}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Siaran sudah berakhir.");
      setSnapshot(data);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Tidak dapat memuat aktivitas Live.");
    }
  }, []);

  useEffect(() => {
    void loadRooms();
    const timer = window.setInterval(() => void loadRooms(), 30000);
    return () => window.clearInterval(timer);
  }, [loadRooms]);

  useEffect(() => {
    if (!session) return;
    void loadSnapshot(session.room.id);
    const timer = window.setInterval(() => void loadSnapshot(session.room.id), 2000);
    return () => window.clearInterval(timer);
  }, [session, loadSnapshot]);


  async function perform(action: "start" | "join" | "end", id?: string) {
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/live", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ action, id, title }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Live tidak dapat diproses.");
      if (action === "end") {
        setSession(null); setIsHost(false); setSnapshot({ chat: [], stats: emptyStats, gifts: [], viewerCount: 0, viewers: [] });
        await loadRooms();
      } else {
        setSnapshot({ chat: [], stats: emptyStats, gifts: [], viewerCount: 0, viewers: [] });
        setSession(data); setIsHost(action === "start");
      }
    } catch (error) { setNotice(error instanceof Error ? error.message : "Live tidak dapat diproses."); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (autoJoinAttempted.current) return;
    const roomId = new URLSearchParams(window.location.search).get("room");
    if (!roomId) return;
    autoJoinAttempted.current = true;
    void perform("join", roomId);
  }, []);

  async function postActivity(payload: { action: "chat" | "reaction" | "gift"; message?: string; reaction?: string; gift?: string }) {
    if (!session) return;
    const response = await fetch("/api/live", {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
      body: JSON.stringify({ id: session.room.id, ...payload }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Aktivitas tidak dapat dikirim.");
    await loadSnapshot(session.room.id);
    if (payload.action === "gift") setFlash(`Gift ${data.gift} terkirim · ${data.points} poin virtual`);
    else if (payload.action === "reaction") setFlash(payload.reaction === "love" ? "Love terkirim!" : "Like terkirim!");
  }

  async function toggleHostFollow() {
    if (!session?.room.host_id || isHost || followBusy) return;
    setFollowBusy(true);
    try {
      const response = await fetch("/api/feed/engagement", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: snapshot.viewerFollows ? "unfollow" : "follow", targetType: "personal", targetUserId: session.room.host_id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Follow belum dapat diperbarui.");
      setSnapshot((current) => ({ ...current, viewerFollows: Boolean(data.following) }));
    } catch (error) { setNotice(error instanceof Error ? error.message : "Follow belum dapat diperbarui."); }
    finally { setFollowBusy(false); }
  }

  async function sendChat(event: FormEvent) {
    event.preventDefault();
    const message = chatDraft.trim();
    if (!message) return;
    try { await postActivity({ action: "chat", message }); setChatDraft(""); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Pesan gagal dikirim."); }
  }

  async function activateHostBroadcast(roomId: string) {
    try {
      const response = await fetch("/api/live", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ action: "activate", id: roomId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Tidak dapat mengaktifkan siaran.");
      setNotice("Siaran aktif dan sudah tampil di Feed serta daftar Live.");
      await loadRooms();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Tidak dapat mengaktifkan siaran."); }
  }

  if (session) {
    return (
      <main className="blin9-live-session min-h-screen bg-[#070b14] px-3 py-4 text-white sm:px-6">
        <div className="mx-auto max-w-[1600px]">
          <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-300">BLIN9 • CREATOR LIVE STUDIO</p><h1 className="mt-1 text-xl font-bold sm:text-2xl">{session.room.title}</h1></div>
            <div className="flex flex-wrap items-center gap-2">
              {!isFullscreen && <button type="button" onClick={() => void toggleLiveFullscreen()} className="rounded-xl border border-cyan-300/25 bg-cyan-500/10 px-4 py-2.5 text-sm font-semibold text-cyan-100">⛶ Layar penuh</button>}
              <button disabled={busy} onClick={() => isHost ? void perform("end", session.room.id) : setSession(null)} className="rounded-xl border border-rose-300/25 bg-rose-500/10 px-4 py-2.5 text-sm font-semibold text-rose-100 disabled:opacity-50">{isHost ? "Akhiri siaran" : "Keluar dari Live"}</button>
            </div>
          </header>
          {notice && <div role="status" className="mb-3 rounded-xl border border-amber-300/25 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">{notice}</div>}
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
            <section ref={liveStageRef} className={`relative min-w-0 overflow-hidden border border-white/10 bg-[#0c1422] ${isFullscreen ? "h-[100dvh] w-screen overflow-y-auto rounded-none" : "rounded-2xl"}`}>
              {isFullscreen && <button type="button" onClick={() => void toggleLiveFullscreen()} className="fixed right-3 top-3 z-[100] rounded-full border border-white/30 bg-slate-950/90 px-4 py-3 text-sm font-bold text-white shadow-xl backdrop-blur-md">✕ Keluar layar penuh</button>}
              <div className="blin9-live-room-stage relative">
              <LiveKitRoom
                video={isHost} audio={isHost} token={session.token} serverUrl={session.serverUrl} connect
                options={liveRoomOptions}
                onConnected={() => { if (isHost) void activateHostBroadcast(session.room.id); }}
                onDisconnected={() => {
                  if (isHost) void fetch("/api/live", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ action: "end", id: session.room.id }) });
                  setSession(null); setIsHost(false); void loadRooms();
                }}
                data-lk-theme="default" style={{ height: isFullscreen ? "100dvh" : "auto", minHeight: isFullscreen ? "100dvh" : "0" }}
              >
                <LiveMediaStage isHost={isHost} visualProcessor={liveVisualProcessor} chat={snapshot.chat} chatDraft={chatDraft} setChatDraft={setChatDraft} onSendChat={sendChat} />
                <RoomAudioRenderer />
              </LiveKitRoom>
              </div>
              <div className="overflow-hidden px-3 py-2 text-xs font-semibold text-blue-100/90" aria-label="Running text Live">
                <style jsx>{`@keyframes blin9-live-marquee { from { transform: translateX(100%); } to { transform: translateX(-100%); } }`}</style>
                <div className="w-max whitespace-nowrap" style={{ animation: "blin9-live-marquee 22s linear infinite" }}>BLIN9 LIVE  •  Selamat datang dan nikmati siaran  •  Hormati sesama penonton  •  {session.room.title}  •  </div>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-white/10 bg-[#0a1321] p-3 sm:grid-cols-4">
                <Stat label="Viewer" value={snapshot.viewerCount} />
                <Stat label="Like" value={snapshot.stats.likes} />
                <Stat label="Love" value={snapshot.stats.loves} />
                <Stat label="Gift" value={snapshot.stats.gift_count} />
              </div>
              <details className="border-t border-white/10"><summary className="cursor-pointer list-none px-4 py-3 text-xs font-bold text-slate-300">Creator Live Insights · Detail statistik <span className="float-right text-slate-500">Buka / tutup</span></summary><div className="px-3 pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-bold">Creator Live Insights</h2><span className="text-[10px] text-slate-500">Pembaruan otomatis tiap 5 detik</span></div>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-white/[0.04] p-3"><p className="text-[10px] text-slate-400">Gift points</p><p className="mt-1 text-lg font-bold">{snapshot.stats.gift_points || 0}</p></div>
                  <div className="rounded-xl bg-white/[0.04] p-3"><p className="text-[10px] text-slate-400">Creator share · 70%</p><p className="mt-1 text-lg font-bold">{snapshot.stats.creator_points || 0}</p></div>
                  <div className="rounded-xl bg-white/[0.04] p-3"><p className="text-[10px] text-slate-400">Platform share · 30%</p><p className="mt-1 text-lg font-bold">{snapshot.stats.platform_points || 0}</p></div>
                </div>
                {isHost && <div className="mt-3 rounded-xl border border-white/10 p-3"><p className="mb-2 text-xs font-bold text-slate-300">Viewer yang sedang menonton</p><p className="text-xs text-slate-400">{snapshot.viewers.length ? snapshot.viewers.join(" · ") : "Belum ada viewer lain."}</p></div>}
                <p className="mt-3 text-[10px] leading-5 text-slate-500">Target video Full HD 1920×1080 hingga 30 FPS. Kualitas aktual menyesuaikan kamera, browser, dan jaringan. Presentasi file dapat dilakukan melalui tombol Share Screen di kontrol LiveKit, lalu pilih jendela atau tab presentasi.</p>
              </div></details>
            </section>

            <aside className="flex min-h-0 max-h-[72vh] flex-col overflow-x-hidden overflow-y-auto rounded-2xl border border-white/10 bg-[#0c1422] xl:sticky xl:top-4 xl:self-start">
              <div className="border-b border-white/10 px-3 py-2.5"><div className="flex items-center justify-between gap-2"><div><h2 className="font-bold">Aktivitas Live</h2><p className="mt-1 text-[10px] text-slate-500">Ruang percakapan Live</p></div>{!isHost && <button onClick={() => void toggleHostFollow()} disabled={followBusy || !session.room.host_id} className="rounded-full border border-blue-300/30 bg-blue-500/10 px-3 py-2 text-xs font-bold text-blue-100 disabled:opacity-50">{followBusy ? "Memproses..." : snapshot.viewerFollows ? "✓ Following" : "+ Follow"}</button>}</div></div>
              <div className="border-b border-white/10 px-3 py-2 text-[11px] text-slate-400">Penonton: <b className="text-white">{snapshot.viewerCount}</b>{snapshot.viewers.length > 0 && <p className="mt-2 truncate text-[11px]">{snapshot.viewers.slice(0,5).join(" · ")}</p>}</div>
              <div className="border-t border-white/10 p-3">
                <p className="mb-2 text-xs font-bold">Interaksi penonton</p>
                <div className="grid grid-cols-2 gap-1.5"><button onClick={() => void postActivity({ action: "reaction", reaction: "like" }).catch((e) => setNotice(e.message))} className="rounded-lg border border-white/10 py-1.5 text-[11px]">👍 Like · {snapshot.stats.likes}</button><button onClick={() => void postActivity({ action: "reaction", reaction: "love" }).catch((e) => setNotice(e.message))} className="rounded-lg border border-white/10 py-1.5 text-[11px]">❤️ Love · {snapshot.stats.loves}</button></div>
                <details className="mt-2 border-t border-white/10 pt-2"><summary className="cursor-pointer text-[10px] font-bold text-slate-400">Gift virtual <span className="float-right">Buka</span></summary>
                <div className="mt-2"><LiveGiftTray onSendGift={(giftCode) => {
                  setSendingGiftCode(giftCode);
                  void postActivity({ action: "gift", gift: giftCode })
                    .catch((error) => setNotice(error instanceof Error ? error.message : "Gift gagal dikirim."))
                    .finally(() => setSendingGiftCode(null));
                }} sendingGiftCode={sendingGiftCode} /></div>
                {flash && <p role="status" className="mt-2 text-center text-[10px] text-emerald-300">{flash}</p>}
              </details>
              </div>
              <LiveInteractivePanel roomId={session.room.id} isHost={isHost} />
              <DataSaverToggle />
              <div className="border-t border-white/10 px-3 py-2"><h3 className="mb-1 text-[11px] font-bold">Gift terbaru</h3>{snapshot.gifts.length ? snapshot.gifts.slice(0, 5).map((gift) => <p key={gift.id} className="py-0.5 text-[10px] text-slate-400">{gift.sender_name} mengirim {gift.gift_label} · {gift.points} pts</p>) : <p className="text-[10px] text-slate-600">Belum ada gift.</p>}</div>
            </aside>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="blin9-live-lobby min-h-screen bg-[#070b14] px-3 pb-12 pt-5 text-white sm:px-6 sm:pt-8">
      <div className="mx-auto max-w-[1500px]">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3"><div><Link href="/feed" className="text-xs font-semibold text-blue-300 hover:text-white">← Kembali ke Feed</Link><p className="mt-3 text-xs font-bold uppercase tracking-[0.24em] text-blue-300">BLIN9 • CREATOR LIVE STUDIO</p><h1 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">Live sekarang</h1><p className="mt-2 max-w-xl text-sm text-slate-400">Mulai siaran Full HD, berinteraksi, dan lihat insight penonton secara langsung.</p></div><button onClick={() => void loadRooms()} className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold">Refresh</button></header>
        <WatchNext />
        <section className="mb-8 rounded-2xl border border-blue-300/20 bg-gradient-to-br from-[#112542] to-[#0c1422] p-4 sm:p-6">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"><label className="block"><span className="mb-2 block text-sm font-semibold text-slate-200">Judul siaran</span><input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="Contoh: Ngobrol bareng komunitas" className="min-h-12 w-full rounded-xl border border-white/15 bg-black/25 px-4 text-sm outline-none focus:border-blue-400" /></label><button disabled={busy || !title.trim()} onClick={() => void perform("start")} className="min-h-12 rounded-xl bg-blue-600 px-6 text-sm font-bold shadow-lg shadow-blue-950/40 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Menyiapkan..." : "＋ Mulai Live"}</button></div>
          <p className="mt-3 text-xs text-slate-400">Kamera, mikrofon, chat, dan screen share tersedia setelah siaran terhubung.</p>
        </section>
        {notice && <div role="status" className="mb-5 rounded-xl border border-amber-300/25 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">{notice}</div>}
        <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">Siaran yang sedang berlangsung</h2><span className="text-xs text-slate-400">{rooms.length} Live</span></div>
        {loading ? <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-sm text-slate-400">Memuat daftar Live…</div> : rooms.length ? <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 sm:gap-4">{rooms.map((room) => <article key={room.id} className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#101b2c] shadow-lg shadow-black/20"><div className="relative flex aspect-video items-center justify-center bg-gradient-to-br from-[#18345a] to-[#080e19]"><span className="rounded-full border border-red-300/30 bg-red-500/15 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-red-200">● Live</span></div><div className="p-3"><h3 className="line-clamp-2 min-h-10 text-sm font-bold leading-5">{room.title}</h3><div className="mt-2 flex items-center gap-2">{room.host_avatar ? <img src={room.host_avatar} alt="" className="h-7 w-7 rounded-full object-cover" /> : <span className="grid h-7 w-7 place-items-center rounded-full bg-blue-500/20 text-xs font-bold text-blue-100">{room.host_name?.slice(0, 1).toUpperCase() || "B"}</span>}<span className="min-w-0 truncate text-xs text-slate-300">{room.host_name}</span></div><button disabled={busy} onClick={() => void perform("join", room.id)} className="mt-3 min-h-10 w-full rounded-lg border border-blue-300/25 bg-blue-500/10 text-xs font-bold text-blue-100 hover:bg-blue-500/20 disabled:opacity-50">Tonton Live</button></div></article>)}</div> : <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.025] px-5 py-14 text-center"><div className="text-3xl">◉</div><h3 className="mt-3 font-bold">Belum ada siaran aktif</h3><p className="mt-1 text-sm text-slate-400">Saat kreator mulai Live, siarannya akan tampil di sini.</p></div>}
      </div>
    </main>
  );
}

function LiveMediaStage({ isHost, visualProcessor, chat, chatDraft, setChatDraft, onSendChat }: { isHost: boolean; visualProcessor: LiveVisualProcessor | null; chat: ChatMessage[]; chatDraft: string; setChatDraft: (value: string) => void; onSendChat: (event: FormEvent) => Promise<void> }) {
  const { localParticipant, isCameraEnabled, isMicrophoneEnabled } = useLocalParticipant();
  const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare], { onlySubscribed: false });
  const [controlError, setControlError] = useState("");
  const [visualMode, setVisualMode] = useState<"original" | "warm" | "cinema" | "dreamy" | "cartoon">("original");
  const [visualDecor, setVisualDecor] = useState<"none" | "flowers" | "hearts" | "sparkles">("none");
  const [layoutMode, setLayoutMode] = useState<"auto" | "split" | "single" | "triple">("auto");
  const [focusedTrackKey, setFocusedTrackKey] = useState("");
  const trackKey = (track: typeof tracks[number]) => `${track.participant.identity}-${track.source}`;
  const firstTrackKey = tracks[0] ? `${tracks[0].participant.identity}-${tracks[0].source}` : "";
  const hasFocusedTrack = tracks.some(track => `${track.participant.identity}-${track.source}` === focusedTrackKey);
  const visibleTracks = layoutMode === "single"
    ? tracks.filter(track => trackKey(track) === focusedTrackKey).slice(0, 1)
    : layoutMode === "split" ? tracks.slice(0, 2)
    : layoutMode === "triple" ? tracks.slice(0, 3)
    : tracks;

  useEffect(() => {
    if (firstTrackKey && !hasFocusedTrack) setFocusedTrackKey(firstTrackKey);
  }, [firstTrackKey, hasFocusedTrack]);

  useEffect(() => {
    visualProcessor?.transformer.update({ mode: visualMode, decor: visualDecor });
  }, [visualProcessor, visualMode, visualDecor]);

  async function toggleCamera() {
    setControlError("");
    try { await localParticipant.setCameraEnabled(!isCameraEnabled); }
    catch (error) { setControlError(error instanceof Error ? error.message : "Kamera tidak dapat diubah."); }
  }

  async function toggleMicrophone() {
    setControlError("");
    try { await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled); }
    catch (error) { setControlError(error instanceof Error ? error.message : "Mikrofon tidak dapat diubah."); }
  }

  return (
    <div className="relative flex min-h-[72vh] w-full flex-col bg-[#05080f]">
      <div className="relative z-30 flex flex-wrap items-center justify-end gap-1 border-b border-white/10 bg-[#080e18] px-2 py-1.5">
        <span className="mr-auto text-[10px] font-semibold text-slate-400">Layout video</span>
        {(["auto", "single", "split", "triple"] as const).map(mode => <button key={mode} type="button" aria-pressed={layoutMode === mode} onClick={() => setLayoutMode(mode)} className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-bold ${layoutMode === mode ? "border-cyan-300/40 bg-cyan-300/10 text-cyan-100" : "border-white/10 text-slate-400"}`}>{mode === "auto" ? "Auto" : mode === "split" ? "2 layar" : mode === "triple" ? "3 layar" : "1 layar"}</button>)}
        {layoutMode === "single" && tracks.length > 1 && <select aria-label="Pilih video utama" value={focusedTrackKey} onChange={event => setFocusedTrackKey(event.target.value)} className="max-w-40 rounded-lg border border-white/10 bg-[#0b1728] px-2 py-2 text-[10px] text-white">{tracks.map(track => <option key={trackKey(track)} value={trackKey(track)}>{track.participant.name || track.participant.identity}{track.source === Track.Source.ScreenShare ? " · Presentasi" : " · Kamera"}</option>)}</select>}
      </div>
      <div className={`grid min-h-[64vh] flex-1 gap-1 p-1 ${layoutMode === "triple" ? "grid-cols-2 lg:grid-cols-3" : layoutMode === "split" || (layoutMode === "auto" && tracks.length > 1) ? "grid-cols-2" : "grid-cols-1"}`}>
        {visibleTracks.map((track) => (
          <div key={`${track.participant.identity}-${track.source}`} className="relative min-h-0 overflow-hidden rounded-lg bg-[#0b1220]">
            <div className="h-full w-full">
              <VideoTrack trackRef={track} className="h-full w-full object-contain" />
            </div>
            {track.source === Track.Source.Camera && <span className="absolute left-3 top-3 rounded-full border border-red-300/30 bg-red-600/90 px-2.5 py-1 text-[10px] font-black tracking-wider text-white shadow-lg">● LIVE</span>}
            <span className="absolute bottom-2 left-2 rounded-md bg-black/65 px-2 py-1 text-[10px] font-semibold text-white">
              {track.participant.name || track.participant.identity}{track.source === Track.Source.ScreenShare ? " · Presentasi" : ""}
            </span>
          </div>
        ))}
        {tracks.length === 0 && (
          <div className="grid min-h-[280px] place-items-center text-center text-sm text-slate-400">
            <div><div className="mb-2 text-3xl">◉</div>{isHost ? "Menghubungkan kamera..." : "Menunggu video kreator..."}</div>
          </div>
        )}
      </div>
      <div className={`pointer-events-none absolute left-3 right-3 z-20 flex flex-col gap-1.5 ${isHost ? "bottom-[4.5rem]" : "bottom-3"}`}>
        <div aria-live="polite" className="flex max-h-32 flex-col items-start gap-1.5 overflow-hidden">
          {chat.slice(-3).map((item) => (
            <div key={item.id} className="max-w-[90%] rounded-lg bg-black/55 px-3 py-1.5 shadow-sm backdrop-blur-sm">
              <p className="break-words text-[11px] leading-4 text-white"><span className="font-bold text-blue-200">{item.sender_name}: </span>{item.message}</p>
            </div>
          ))}
        </div>
        <form onSubmit={onSendChat} className="pointer-events-auto flex max-w-xl items-center gap-2 rounded-full border border-white/15 bg-black/65 p-1.5 shadow-lg backdrop-blur-md">
          <input value={chatDraft} onChange={(event) => setChatDraft(event.target.value)} maxLength={500} placeholder="Tulis komentar Live..." aria-label="Tulis komentar Live" className="min-w-0 flex-1 bg-transparent px-3 py-1.5 text-xs text-white outline-none placeholder:text-slate-300" />
          <button type="submit" disabled={!chatDraft.trim()} className="rounded-full bg-blue-600 px-4 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">Kirim</button>
        </form>
      </div>
      {isHost && (
        <details className="relative z-30 border-t border-white/10 bg-[#0a111e]"><summary className="cursor-pointer list-none px-3 py-2.5 text-xs font-bold text-slate-200">✦ Pengaturan kamera · Visual mode, dekorasi, mic & kamera <span className="float-right text-slate-400">Buka / tutup</span></summary><div className="px-2 pb-2">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div><p className="text-[11px] font-bold text-white">✦ Live Visual Studio</p><p className="text-[9px] text-slate-500">Efek kamera</p></div>
            <span className="rounded-full bg-rose-500/15 px-2.5 py-1 text-[10px] font-black text-rose-200">● ON AIR</span>
          </div>
          <div className="mb-2">
            <p className="mb-1 text-[9px] font-bold uppercase tracking-wider text-slate-500">Visual mode</p>
            <div className="grid grid-cols-5 gap-1.5">
              {([{id:"original",label:"Original",icon:"◉"},{id:"warm",label:"Warm",icon:"☀"},{id:"cinema",label:"Cinema",icon:"▣"},{id:"dreamy",label:"Dreamy",icon:"☁"},{id:"cartoon",label:"Cartoon style",icon:"✧"}] as const).map(item => <button key={item.id} type="button" aria-pressed={visualMode===item.id} onClick={()=>setVisualMode(item.id)} className={`min-h-9 rounded-lg border px-1 py-1 text-[9px] font-semibold transition ${visualMode===item.id ? "border-cyan-300/60 bg-cyan-300/10 text-cyan-100" : "border-white/10 bg-white/[.025] text-slate-300"}`}><span className="mr-1 text-[11px]">{item.icon}</span>{item.label}</button>)}
            </div>
            <p className="mt-1 text-[8px] leading-3 text-emerald-200">{visualProcessor ? "Efek diproses pada track kamera sebelum dikirim ke LiveKit; penonton menerima efek yang sama." : "Browser ini belum mendukung pemrosesan efek video. Siaran tetap dapat berjalan tanpa efek."}</p>
            {visualMode === "cartoon" && <p className="mt-1 text-[8px] leading-3 text-amber-200">Cartoon style saat ini adalah gaya warna kontras, belum mengubah wajah menjadi ilustrasi AI.</p>}
          </div>
          <div className="mb-3">
            <p className="mb-1 text-[9px] font-bold uppercase tracking-wider text-slate-500">Dekorasi kamera</p>
            <div className="grid grid-cols-4 gap-1.5">
              {([{id:"none",label:"Tanpa",icon:"○"},{id:"flowers",label:"Bunga",icon:"🌸"},{id:"hearts",label:"Hearts",icon:"💗"},{id:"sparkles",label:"Sparkles",icon:"✨"}] as const).map(item => <button key={item.id} type="button" aria-pressed={visualDecor===item.id} onClick={()=>setVisualDecor(item.id)} className={`min-h-8 rounded-lg border px-1 py-1 text-[9px] font-semibold ${visualDecor===item.id ? "border-pink-300/50 bg-pink-300/10 text-pink-100" : "border-white/10 text-slate-300"}`}><span className="mr-1 text-sm">{item.icon}</span>{item.label}</button>)}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-white/10 pt-2">
          <button type="button" onClick={() => void toggleMicrophone()} aria-pressed={isMicrophoneEnabled} className={`min-h-8 min-w-24 touch-manipulation cursor-pointer rounded-full px-3 py-1.5 text-[10px] font-bold ${isMicrophoneEnabled ? "bg-white/10 text-white" : "bg-rose-500/20 text-rose-200"}`}>
            {isMicrophoneEnabled ? "Mic aktif" : "Mic mati"}
          </button>
          <button type="button" onClick={() => void toggleCamera()} aria-pressed={isCameraEnabled} className={`min-h-11 min-w-28 touch-manipulation cursor-pointer rounded-full px-4 py-2 text-xs font-bold ${isCameraEnabled ? "bg-white/10 text-white" : "bg-rose-500/20 text-rose-200"}`}>
            {isCameraEnabled ? "Kamera aktif" : "Kamera mati"}
          </button>
          {controlError && <span role="status" className="w-full text-center text-[10px] text-rose-200">{controlError}</span>}
          </div>
          </div>
        </details>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return <div className="rounded-xl bg-white/[0.04] px-3 py-2"><p className="text-[10px] text-slate-500">{label}</p><p className="mt-1 text-lg font-bold tabular-nums">{value || 0}</p></div>;
}
