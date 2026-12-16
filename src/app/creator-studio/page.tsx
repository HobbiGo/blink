"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import CreatorProjectsPanel from "./CreatorProjectsPanel";


const presets = [
  { name: "Original", value: "none" },
  { name: "Bright", value: "brightness(1.12) contrast(1.05) saturate(1.12)" },
  { name: "Warm", value: "sepia(.18) saturate(1.2) brightness(1.04)" },
  { name: "Mono", value: "grayscale(1) contrast(1.08)" },
  { name: "Soft", value: "brightness(1.06) contrast(.92) saturate(.88)" },
];

const ideas = [
  { title: "Cerita di balik layar", text: "Satu hal yang jarang orang lihat dari proses saya adalah…" },
  { title: "Tips singkat", text: "3 hal yang ingin saya ketahui sebelum mulai…" },
  { title: "Sebelum & sesudah", text: "Ini proses perubahan dari awal sampai hasil akhirnya." },
  { title: "Cerita komunitas", text: "Momen paling berkesan bersama komunitas minggu ini…" },
];

export default function CreatorStudioPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [preset, setPreset] = useState("none");
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [zoom, setZoom] = useState(1);
  const [flipHorizontal, setFlipHorizontal] = useState(false);
  const [aiSelfiePrompt, setAiSelfiePrompt] = useState("Latar studio kreatif dengan pencahayaan lembut dan nuansa editorial.");
  const [aiSelfieBusy, setAiSelfieBusy] = useState(false);
  const [aiSelfieConsent, setAiSelfieConsent] = useState(false);
  const [aiSelfieResult, setAiSelfieResult] = useState("");
  const [creatorProjects, setCreatorProjects] = useState<Array<{ id: string; title: string; status: string }>>([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [saveAiBusy, setSaveAiBusy] = useState(false);
  const [aiSaveNotice, setAiSaveNotice] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiResult, setAiResult] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");
  const [stats, setStats] = useState({ posts: 0, likes: 0, comments: 0, shares: 0 });
  const [monthLabel, setMonthLabel] = useState("");
  const [statsState, setStatsState] = useState<"loading" | "ready" | "error">("loading");
  const imageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    let active = true;
    fetch("/api/creator/projects", { credentials: "same-origin", cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Project list unavailable.");
        return Array.isArray(data.projects) ? data.projects : [];
      })
      .then((items: Array<{ id: string; title: string; status: string }>) => {
        if (!active) return;
        const editable = items.filter(item => item.status !== "published" && item.status !== "archived");
        setCreatorProjects(editable);
        setSelectedProjectId(current => current || editable[0]?.id || "");
      })
      .catch(() => { if (active) setCreatorProjects([]); });
    fetch("/api/creator/summary", { credentials: "same-origin", cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.error || "Monthly summary unavailable.");
        return data.summary;
      })
      .then((summary: { posts: number; likes: number; comments: number; shares: number; month_label?: string }) => {
        if (!active) return;
        setStats({ posts: Number(summary.posts || 0), likes: Number(summary.likes || 0), comments: Number(summary.comments || 0), shares: Number(summary.shares || 0) });
        setMonthLabel(summary.month_label || "Bulan ini");
        setStatsState("ready");
      })
      .catch(() => { if (active) setStatsState("error"); });
    return () => { active = false; };
  }, []);

  async function askAi() {
    const prompt = aiPrompt.trim();
    if (!prompt) { setAiError("Tuliskan tema atau jenis konten terlebih dahulu."); return; }
    setAiBusy(true); setAiError(""); setAiResult("");
    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Bantu saya sebagai creator BLIN9. Buat ide konten singkat dalam Bahasa Indonesia berdasarkan brief ini: " + prompt + ". Berikan 3 hook pembuka, satu caption siap pakai, dan ajakan interaksi. Jangan mengarang tren atau statistik aktual."
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "AI Creator belum dapat digunakan.");
      setAiResult(data.message || "");
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "AI Creator sedang tidak tersedia.");
    } finally { setAiBusy(false); }
  }

  async function generateAiSelfie() {
    if (!file) { setAiError("Pilih foto terlebih dahulu."); return; }
    setAiSelfieBusy(true);
    setAiError("");
    try {
      const form = new FormData();
      form.append("image", file, file.name);
      form.append("prompt", aiSelfiePrompt);
      form.append("consent", String(aiSelfieConsent));
      const response = await fetch("/api/creator/ai-selfie", { method: "POST", credentials: "same-origin", body: form });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "AI Selfie belum dapat digunakan.");
      setAiSelfieResult(data.imageDataUrl);
      setPreview(data.imageDataUrl);
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "AI Selfie sedang tidak tersedia.");
    } finally {
      setAiSelfieBusy(false);
    }
  }

  async function saveAiSelfieToProject() {
    if (!aiSelfieResult || !selectedProjectId || saveAiBusy) return;
    setSaveAiBusy(true);
    setAiError("");
    setAiSaveNotice("");
    try {
      const imageResponse = await fetch(aiSelfieResult);
      const imageBlob = await imageResponse.blob();
      if (imageBlob.size <= 0 || imageBlob.size > 10 * 1024 * 1024) throw new Error("Hasil AI Selfie melebihi batas 10 MB.");
      const fileName = `blin9-ai-selfie-${Date.now()}.png`;
      const prepared = await fetch("/api/media/upload", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName, mimeType: "image/png", sizeBytes: imageBlob.size, category: "feed" }),
      });
      const uploadData = await prepared.json();
      if (!prepared.ok) throw new Error(uploadData.error || "Penyimpanan foto belum dapat dimulai.");
      const upload = uploadData.upload;
      const stored = await fetch(upload.uploadUrl, { method: "PUT", headers: upload.headers, body: imageBlob });
      if (!stored.ok) throw new Error("Hasil AI Selfie gagal dikirim ke penyimpanan.");
      const completed = await fetch("/api/media/complete", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaId: upload.mediaId, objectKey: upload.objectKey, fileName, mimeType: "image/png", sizeBytes: imageBlob.size, category: "feed" }),
      });
      const completedData = await completed.json();
      if (!completed.ok) throw new Error(completedData.error || "Verifikasi foto gagal.");
      const attached = await fetch(`/api/creator/projects/${selectedProjectId}/media`, {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaId: completedData.media.id, role: "source" }),
      });
      const attachedData = await attached.json();
      if (!attached.ok) throw new Error(attachedData.error || "Foto tersimpan tetapi gagal ditautkan ke project.");
      setAiSaveNotice("Hasil AI Selfie berhasil disimpan ke R2 dan ditambahkan ke project.");
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "Hasil AI Selfie belum dapat disimpan.");
    } finally {
      setSaveAiBusy(false);
    }
  }

  function downloadEdited() {
    const image = imageRef.current;
    if (!image || !file) return;
    const canvas = document.createElement("canvas");
    const sideways = rotation === 90 || rotation === 270;
    canvas.width = sideways ? image.naturalHeight : image.naturalWidth;
    canvas.height = sideways ? image.naturalWidth : image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) { setAiError("Browser tidak mendukung ekspor gambar."); return; }
    context.filter = preset;
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate((rotation * Math.PI) / 180);
    context.scale((flipHorizontal ? -1 : 1) * zoom, zoom);
    context.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2, image.naturalWidth, image.naturalHeight);
    canvas.toBlob(blob => {
      if (!blob) { setAiError("Gambar gagal diekspor."); return; }
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = "blin9-edited-photo.png"; anchor.click();
      URL.revokeObjectURL(url);
    }, "image/png");
  }

  return (
    <main className="min-h-screen bg-[#070b14] px-4 pb-12 pt-5 text-white sm:px-7">
      <div className="mx-auto max-w-6xl">
        <header className="mb-7 flex items-center justify-between gap-3 border-b border-white/10 pb-4">
          <Link href="/feed" className="text-lg font-black tracking-tight">BLIN9<span className="text-blue-400">.</span></Link>
          <div className="flex items-center gap-2">
            <Link href="/chat" className="rounded-full border border-white/10 px-3 py-2 text-xs text-slate-200">Inbox</Link>
            <Link href="/feed" className="hidden rounded-full bg-white/10 px-3 py-2 text-xs text-white sm:inline-flex">← Feed</Link>
          </div>
        </header>

        <div className="mb-7">
          <p className="text-[10px] font-bold uppercase tracking-[.25em] text-cyan-300">BLIN9 · CREATOR STUDIO</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Create something worth sharing.</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Satu tempat untuk merancang ide, menyiapkan foto, dan mengembangkan konten untuk Feed dan Clips.</p>
        </div>

        <CreatorProjectsPanel />

        <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-bold">Monthly Recap</h2><span className="text-xs text-slate-500">{monthLabel || "Bulan berjalan"}</span></div>
        <section className="mb-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Posts", stats.posts], ["Likes", stats.likes], ["Comments", stats.comments], ["Shares", stats.shares],
          ].map(([label, value]) => <div key={label} className="rounded-2xl border border-white/10 bg-[#0c1422] p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{statsState === "ready" ? value : statsState === "loading" ? "…" : "—"}</p></div>)}
        </section>
        {statsState === "error" && <p className="mb-5 text-xs text-amber-300">Rekap belum dapat dimuat. Angka tidak ditampilkan agar tidak menyesatkan.</p>}
        <p className="mb-6 text-[11px] text-slate-500">Rekap bulan berjalan dari database BLIN9: postingan, love, chat, dan share. Views belum tersedia karena belum ada pencatatan view yang tervalidasi.</p>

        <div className="grid gap-6 lg:grid-cols-[1.15fr_.85fr]">
          <section className="rounded-3xl border border-blue-400/20 bg-gradient-to-br from-[#11233b] to-[#0c1422] p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div><p className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">AI Creator Assistant</p><h2 className="mt-1 text-xl font-bold">Bantu ide dan caption</h2></div>
              <span className="rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] text-emerald-200">AI service</span>
            </div>
            <p className="mb-4 text-sm text-slate-400">Ceritakan tema, audiens, atau tujuan konten. AI membantu membuat hook, caption, dan ajakan interaksi.</p>
            <textarea value={aiPrompt} onChange={e => setAiPrompt(e.target.value)} rows={3} maxLength={1500} placeholder="Contoh: video 30 detik tentang proses membuat kopi untuk pemula…" className="w-full rounded-xl border border-white/10 bg-[#07111f] p-3 text-sm text-white outline-none focus:border-cyan-400/50" />
            {aiError && <p role="alert" className="mt-3 rounded-lg bg-rose-500/10 p-3 text-xs text-rose-200">{aiError}</p>}
            <button type="button" onClick={() => void askAi()} disabled={aiBusy || !aiPrompt.trim()} className="mt-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-3 text-xs font-bold disabled:opacity-50">{aiBusy ? "Sedang membuat ide…" : "✦ Buat ide dengan AI"}</button>
            {aiResult && <div className="mt-4 whitespace-pre-wrap rounded-xl border border-cyan-300/15 bg-black/20 p-4 text-sm leading-7 text-slate-200"><div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-cyan-300">Hasil AI</div>{aiResult}<div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => void navigator.clipboard.writeText(aiResult)} className="rounded-lg border border-white/10 px-3 py-2 text-xs">Salin hasil</button><Link href="/create" className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold">Buat postingan</Link></div></div>}
          </section>

          <section className="rounded-3xl border border-white/10 bg-[#0c1422] p-5 sm:p-6">
            <p className="text-[10px] font-bold uppercase tracking-widest text-blue-300">Quick publish</p>
            <h2 className="mt-1 text-xl font-bold">Mulai buat konten</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Link href="/create" className="rounded-2xl border border-white/10 bg-white/[.03] p-4 hover:border-blue-400/40"><span className="text-2xl">✎</span><span className="mt-2 block text-sm font-bold">Post teks</span><span className="mt-1 block text-xs text-slate-500">Cerita dan update</span></Link>
              <Link href="/create" className="rounded-2xl border border-white/10 bg-white/[.03] p-4 hover:border-blue-400/40"><span className="text-2xl">▧</span><span className="mt-2 block text-sm font-bold">Foto / video</span><span className="mt-1 block text-xs text-slate-500">Terbitkan ke Feed</span></Link>
              <Link href="/live" className="rounded-2xl border border-white/10 bg-white/[.03] p-4 hover:border-rose-400/40"><span className="text-2xl text-rose-300">●</span><span className="mt-2 block text-sm font-bold">Go Live</span><span className="mt-1 block text-xs text-slate-500">Siaran langsung</span></Link>
              <Link href="/clips" className="rounded-2xl border border-white/10 bg-white/[.03] p-4 hover:border-blue-400/40"><span className="text-2xl">▤</span><span className="mt-2 block text-sm font-bold">My Clips</span><span className="mt-1 block text-xs text-slate-500">Video pendek</span></Link>
            </div>
          </section>
        </div>

        <section className="mt-7 overflow-hidden rounded-3xl border border-fuchsia-300/20 bg-gradient-to-br from-[#211b3c] via-[#111a30] to-[#0b1422] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-fuchsia-200">BLIN9 · LIVE VISUAL STUDIO</p><h2 className="mt-2 text-2xl font-black">Buat Live lebih ekspresif.</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">Pilih suasana kamera dan dekorasi. Filter serta dekorasi diproses pada video keluar LiveKit sehingga ikut terlihat oleh penonton.</p></div>
            <span className="rounded-full border border-rose-300/25 bg-rose-500/15 px-3 py-1.5 text-[10px] font-black text-rose-200">● LIVE READY</span>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[{icon:"◉",name:"Original",desc:"Warna alami"},{icon:"☀",name:"Warm & Cinema",desc:"Nuansa hangat atau film"},{icon:"🌸",name:"Flower Mood",desc:"Dekorasi bunga"},{icon:"✨",name:"Dream & Sparkle",desc:"Kilau dan suasana dreamy"}].map(item => <div key={item.name} className="rounded-2xl border border-white/10 bg-black/20 p-3"><span className="text-2xl">{item.icon}</span><p className="mt-2 text-xs font-bold text-white">{item.name}</p><p className="mt-1 text-[10px] text-slate-400">{item.desc}</p></div>)}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/20 p-3">
            <div><p className="text-xs font-bold text-white">Efek kamera & dekorasi</p><p className="mt-1 text-[10px] text-slate-400">Kontrol efek tersedia di ruang siaran Live.</p></div>
            <Link href="/live" className="rounded-xl bg-fuchsia-600 px-5 py-3 text-xs font-bold text-white shadow-lg shadow-fuchsia-950/30">Buka Live Visual Studio →</Link>
          </div>
          <p className="mt-3 text-[10px] leading-5 text-amber-200/90">Catatan: Cartoon-style saat ini berupa filter warna kontras. Transformasi wajah menjadi kartun AI membutuhkan mesin pemrosesan video tambahan.</p>
        </section>

        <section className="mt-7 rounded-3xl border border-white/10 bg-[#0c1422] p-5 sm:p-6">
          <div className="mb-4"><p className="text-[10px] font-bold uppercase tracking-widest text-blue-300">Photo editor</p><h2 className="mt-1 text-xl font-bold">Edit foto sederhana</h2><p className="mt-1 text-xs text-slate-500">Filter diproses langsung di browser. File asli tidak dikirim ke server sampai kamu memilih untuk mengunggahnya.</p></div>
          <label className="inline-flex cursor-pointer items-center rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs font-semibold hover:bg-white/10">Pilih foto<input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => { const selected = e.target.files?.[0]; if (selected && selected.size <= 10 * 1024 * 1024) { setFile(selected); setAiError(""); } else if (selected) setAiError("Ukuran foto maksimal 10 MB."); e.target.value = ""; }} /></label>
          {preview && <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1fr)_220px]">
            <div className="overflow-hidden rounded-2xl bg-black/40"><img ref={imageRef} src={preview} alt="Photo preview" className="max-h-[480px] w-full object-contain" style={{ filter: preset, transform: `rotate(${rotation}deg) scaleX(${flipHorizontal ? -1 : 1}) scale(${zoom})` }} /></div>
            <div><p className="mb-3 text-xs font-bold text-slate-300">AI Selfie · gaya kreatif</p><textarea value={aiSelfiePrompt} onChange={e => setAiSelfiePrompt(e.target.value)} maxLength={500} rows={3} placeholder="Contoh: ilustrasi cat air dengan latar taman..." className="mb-2 w-full rounded-xl border border-white/10 bg-[#07111f] p-3 text-xs text-white outline-none focus:border-cyan-400/50" /><label className="mb-3 flex items-start gap-2 text-[10px] leading-4 text-slate-400"><input type="checkbox" checked={aiSelfieConsent} onChange={e => setAiSelfieConsent(e.target.checked)} className="mt-0.5 accent-fuchsia-500" /><span>Saya setuju foto dikirim ke layanan AI untuk diproses. Jangan unggah foto orang lain tanpa izin. Hasil dapat disimpan ke project pilihan.</span></label><button type="button" onClick={() => void generateAiSelfie()} disabled={!file || !aiSelfieConsent || aiSelfieBusy || !aiSelfiePrompt.trim()} className="mb-3 w-full rounded-xl bg-fuchsia-600 px-4 py-3 text-xs font-bold disabled:opacity-50">{aiSelfieBusy ? "AI sedang mengolah foto…" : "✧ Buat AI Selfie"}</button>{aiSelfieResult && <div className="mb-4 rounded-xl border border-cyan-300/20 bg-cyan-300/[.04] p-3"><p className="mb-2 text-[10px] font-bold text-cyan-100">Simpan hasil ke Creator Project</p><select value={selectedProjectId} onChange={e => setSelectedProjectId(e.target.value)} className="mb-2 w-full rounded-lg border border-white/10 bg-[#091525] px-3 py-2 text-[11px] text-slate-100"><option value="">Pilih project…</option>{creatorProjects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}</select><button type="button" onClick={() => void saveAiSelfieToProject()} disabled={!selectedProjectId || saveAiBusy} className="w-full rounded-lg border border-cyan-300/30 bg-cyan-400/10 px-3 py-2 text-[11px] font-bold text-cyan-100 disabled:opacity-40">{saveAiBusy ? "Menyimpan ke R2…" : "Simpan ke project"}</button><p className="mt-2 text-[9px] leading-4 text-slate-500">Foto akan tersimpan sebagai media milik akunmu di R2 dan ditautkan ke project terpilih.</p>{aiSaveNotice && <p role="status" className="mt-2 text-[10px] text-emerald-300">{aiSaveNotice}</p>}</div>}<p className="mb-3 text-xs font-bold text-slate-300">Pilih filter</p><div className="grid grid-cols-2 gap-2">{presets.map(item => <button key={item.name} type="button" onClick={() => setPreset(item.value)} className={`rounded-xl border px-3 py-3 text-xs ${preset === item.value ? "border-cyan-300/50 bg-cyan-400/10 text-cyan-100" : "border-white/10 text-slate-300"}`}>{item.name}</button>)}</div><p className="mb-2 mt-4 text-xs font-bold text-slate-300">Transformasi foto</p><div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setRotation(value => ((value + 90) % 360) as 0 | 90 | 180 | 270)} className="rounded-xl border border-white/10 px-3 py-2 text-xs">↻ Putar 90°</button><button type="button" onClick={() => setFlipHorizontal(value => !value)} className={`rounded-xl border px-3 py-2 text-xs ${flipHorizontal ? "border-cyan-300/40 bg-cyan-300/10 text-cyan-100" : "border-white/10"}`}>⇋ Cermin</button></div><label className="mt-4 block text-xs font-bold text-slate-300">Zoom / crop <span className="float-right font-normal text-slate-400">{Math.round(zoom * 100)}%</span><input type="range" min="1" max="2" step="0.05" value={zoom} onChange={e => setZoom(Number(e.target.value))} className="mt-2 w-full accent-cyan-400" /></label><button type="button" onClick={() => { setPreset("none"); setRotation(0); setZoom(1); setFlipHorizontal(false); }} className="mt-3 w-full rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300">Reset edit</button><button type="button" onClick={downloadEdited} className="mt-3 w-full rounded-xl bg-blue-600 px-4 py-3 text-xs font-bold">Download hasil edit</button><button type="button" onClick={() => { setFile(null); setPreset("none"); setRotation(0); setZoom(1); setFlipHorizontal(false); }} className="mt-2 w-full rounded-xl border border-white/10 px-4 py-3 text-xs text-slate-300">Hapus foto</button></div>
          </div>}
        </section>

        <section className="mt-7">
          <div className="mb-4"><p className="text-[10px] font-bold uppercase tracking-widest text-blue-300">Creator toolkit</p><h2 className="mt-1 text-xl font-bold">Tools untuk produksi konten</h2></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-[#0c1422] p-4"><div className="text-2xl">✂</div><h3 className="mt-2 font-bold">Auto Cut</h3><p className="mt-1 text-xs leading-5 text-slate-400">Deteksi jeda hening dan buat varian video Auto Cut tanpa mengubah file asli. Jalankan dari tombol Auto Cut pada video di Creator Workspace.</p><span className="mt-3 inline-block rounded-full bg-cyan-400/10 px-2 py-1 text-[10px] text-cyan-200">Worker terintegrasi · Render Preview diperlukan</span></div>
            <div className="rounded-2xl border border-white/10 bg-[#0c1422] p-4"><div className="text-2xl">▤</div><h3 className="mt-2 font-bold">Auto Subtitle</h3><p className="mt-1 text-xs leading-5 text-slate-400">Pipeline transkripsi bertimestamp dan WebVTT sudah terhubung ke Media Engine. Aktif setelah API key dipasang di Vercel Preview dan Render.</p><span className="mt-3 inline-block rounded-full bg-cyan-400/10 px-2 py-1 text-[10px] text-cyan-200">Backend terintegrasi · kredensial diperlukan</span></div>
            <div className="rounded-2xl border border-white/10 bg-[#0c1422] p-4"><div className="text-2xl">✧</div><h3 className="mt-2 font-bold">AI Selfie</h3><p className="mt-1 text-xs leading-5 text-slate-400">AI image edit dengan prompt kreatif, batas 3 proses per hari, dan perlindungan identitas. Hasil dapat diunduh atau disimpan langsung ke Creator Project.</p><span className="mt-3 inline-block rounded-full bg-cyan-400/10 px-2 py-1 text-[10px] text-cyan-200">Backend terintegrasi · API key diperlukan</span></div>
            <div className="rounded-2xl border border-white/10 bg-[#0c1422] p-4"><div className="text-2xl">♫</div><h3 className="mt-2 font-bold">My Audio Library</h3><p className="mt-1 text-xs leading-5 text-slate-400">Library privat untuk audio yang kamu unggah, dengan preview, normalisasi audio, dan penambahan ke project. Bukan katalog musik komersial.</p><Link href="#creator-workspace" className="mt-3 inline-block rounded-full bg-cyan-400/10 px-2 py-1 text-[10px] text-cyan-200">Buka Creator Workspace</Link></div>
            <div className="rounded-2xl border border-white/10 bg-[#0c1422] p-4"><div className="text-2xl">▥</div><h3 className="mt-2 font-bold">Media Sequence</h3><p className="mt-1 text-xs leading-5 text-slate-400">Susun urutan media dan audio dalam project sebelum menerbitkan ke Feed. Trim, transisi, dan render final masih tahap berikutnya.</p><Link href="#creator-workspace" className="mt-3 inline-block rounded-full bg-cyan-400/10 px-2 py-1 text-[10px] text-cyan-200">Atur media project</Link></div>
          </div>
        </section>

        <section className="mt-7 grid gap-5 lg:grid-cols-2">
          <div className="rounded-3xl border border-white/10 bg-[#0c1422] p-5">
            <p className="text-[10px] font-bold uppercase tracking-widest text-blue-300">Template & suggestions</p><h2 className="mt-1 text-xl font-bold">Mulai dari ide</h2>
            <div className="mt-4 space-y-2">{ideas.map(idea => <button key={idea.title} type="button" onClick={() => { setAiPrompt(idea.text); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="w-full rounded-xl border border-white/10 bg-white/[.025] p-3 text-left hover:border-blue-400/30"><span className="block text-sm font-semibold">{idea.title}</span><span className="mt-1 block text-xs text-slate-400">{idea.text}</span></button>)}</div>
          </div>
          <div className="rounded-3xl border border-white/10 bg-[#0c1422] p-5">
            <p className="text-[10px] font-bold uppercase tracking-widest text-blue-300">Trend discovery</p><h2 className="mt-1 text-xl font-bold">Ide tren konten</h2>
            <p className="mt-3 text-sm leading-6 text-slate-400">Belum ada sumber tren real-time yang terhubung. Untuk sementara, gunakan format yang bisa kamu kembangkan sendiri:</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-300"><li>• Behind the scenes</li><li>• Tutorial singkat dan tips</li><li>• Before / after</li><li>• Cerita komunitas dan kolaborasi</li></ul>
            <p className="mt-4 text-[11px] text-amber-200">Saran ini adalah ide editorial, bukan klaim tren populer saat ini.</p>
          </div>
        </section>

        <footer className="mt-9 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-xs text-slate-500"><span>BLIN9 · CONNECT BEYOND BOUNDARIES</span><Link href="/feed" className="text-cyan-300">Kembali ke Feed →</Link></footer>
      </div>
    </main>
  );
}
