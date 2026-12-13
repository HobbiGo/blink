"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type ProjectType = "short" | "long" | "multimedia" | "live";
type ProjectMedia = { id: string; public_url?: string; original_filename: string; media_type: string; mime_type: string; size_bytes: number; role: string };
type AudioTrack = { id: string; public_url: string; original_filename: string; mime_type: string; size_bytes: number };
type Project = {
  id: string;
  title: string;
  project_type: ProjectType;
  status: string;
  project_data?: Record<string, unknown>;
  version: number;
  autosaved_at: string | null;
  updated_at: string;
};

const FORMATS: { value: ProjectType; label: string; detail: string }[] = [
  { value: "short", label: "Short video", detail: "Video vertikal singkat" },
  { value: "long", label: "Long video", detail: "Video panjang / episode" },
  { value: "multimedia", label: "Multimedia post", detail: "Foto, teks, audio, carousel" },
  { value: "live", label: "Live project", detail: "Rencana dan catatan siaran" },
];

export default function CreatorProjectsPanel() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [active, setActive] = useState<Project | null>(null);
  const [title, setTitle] = useState("");
  const [script, setScript] = useState("");
  const [caption, setCaption] = useState("");
  const captionRef = useRef<HTMLTextAreaElement>(null);
  const [publishVisibility, setPublishVisibility] = useState<"public" | "private">("public");
  const [format, setFormat] = useState<ProjectType>("multimedia");
  const [projectMedia, setProjectMedia] = useState<ProjectMedia[]>([]);
  const [audioTracks, setAudioTracks] = useState<AudioTrack[]>([]);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const versionRef = useRef(0);
  const saveSequence = useRef(0);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/creator/projects", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Draft belum dapat dimuat.");
      setProjects(data.projects || []);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Draft belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadProjects(); }, [loadProjects]);

  const loadAudioLibrary = useCallback(async () => {
    try {
      const response = await fetch("/api/creator/audio-library", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (response.ok) setAudioTracks(data.tracks || []);
    } catch {
      // Audio library availability must not block editing a project.
    }
  }, []);

  async function openProject(project: Project) {
    setActive(null);
    setProjectMedia([]);
    setNotice("Memuat project…");
    setError("");
    try {
      const [projectResponse, mediaResponse] = await Promise.all([
        fetch(`/api/creator/projects/${project.id}`, { credentials: "same-origin", cache: "no-store" }),
        fetch(`/api/creator/projects/${project.id}/media`, { credentials: "same-origin", cache: "no-store" }),
      ]);
      const [projectData, mediaData] = await Promise.all([projectResponse.json(), mediaResponse.json()]);
      if (!projectResponse.ok) throw new Error(projectData.error || "Draft gagal dimuat.");
      if (!mediaResponse.ok) throw new Error(mediaData.error || "Media project gagal dimuat.");
      const fullProject = projectData.project as Project;
      setActive(fullProject);
      setTitle(fullProject.title || "");
      setScript(typeof fullProject.project_data?.script === "string" ? fullProject.project_data.script : "");
      setCaption(typeof fullProject.project_data?.caption === "string" ? fullProject.project_data.caption : "");
      setFormat(fullProject.project_type);
      versionRef.current = fullProject.version;
      setProjectMedia(mediaData.media || []);
      await loadAudioLibrary();
      setNotice("Draft dibuka.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Project gagal dimuat.");
      setNotice("Project belum dapat dibuka.");
    }
  }

  async function createProject() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/creator/projects", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Untitled project", projectType: format, projectData: { script: "", caption: "", notes: "" } }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Project tidak dapat dibuat.");
      await loadProjects();
      openProject(data.project);
      setNotice("Project baru dibuat. Perubahan akan tersimpan otomatis.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Project tidak dapat dibuat.");
    } finally { setBusy(false); }
  }

  useEffect(() => {
    if (!active || active.status === "published") return;
    const sequence = ++saveSequence.current;
    const timer = window.setTimeout(async () => {
      setNotice("Menyimpan draft…");
      try {
        const response = await fetch(`/api/creator/projects/${active.id}`, {
          method: "PATCH", credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            version: versionRef.current,
            title: title.trim() || "Untitled project",
            projectData: { script, caption, format },
          }),
        });
        const data = await response.json();
        if (!response.ok) {
          if (response.status === 409) throw new Error("Draft berubah di sesi lain. Muat ulang project untuk menghindari perubahan tertimpa.");
          throw new Error(data.error || "Autosave gagal.");
        }
        if (sequence !== saveSequence.current) return;
        versionRef.current = data.project.version;
        setActive(data.project);
        setProjects(current => current.map(item => item.id === data.project.id ? { ...item, ...data.project } : item));
        setNotice("Tersimpan otomatis");
        setError("");
      } catch (e) {
        if (sequence === saveSequence.current) {
          setNotice("Belum tersimpan");
          setError(e instanceof Error ? e.message : "Autosave gagal.");
        }
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [active?.id, title, script, caption, format]);

  async function uploadMedia(file: File) {
    if (!active) return;
    const allowed = file.type.startsWith("image/") || file.type.startsWith("video/") || file.type.startsWith("audio/");
    const max = file.type.startsWith("image/") ? 10 : file.type.startsWith("video/") ? 100 : 20;
    if (!allowed || file.size <= 0 || file.size > max * 1024 * 1024) {
      setError(`Format tidak didukung atau ukuran melebihi batas ${max} MB.`);
      return;
    }
    setUploading(true);
    setError("");
    try {
      const prepared = await fetch("/api/media/upload", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName: file.name, mimeType: file.type, sizeBytes: file.size, category: "feed" }),
      });
      const uploadData = await prepared.json();
      if (!prepared.ok) throw new Error(uploadData.error || "Upload tidak dapat dimulai.");
      const upload = uploadData.upload;
      const stored = await fetch(upload.uploadUrl, { method: "PUT", headers: upload.headers, body: file });
      if (!stored.ok) throw new Error("File gagal dikirim ke penyimpanan.");
      const completed = await fetch("/api/media/complete", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaId: upload.mediaId, objectKey: upload.objectKey, fileName: file.name, mimeType: file.type, sizeBytes: file.size, category: "feed" }),
      });
      const completedData = await completed.json();
      if (!completed.ok) throw new Error(completedData.error || "Verifikasi media gagal.");
      const attached = await fetch(`/api/creator/projects/${active.id}/media`, {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaId: completedData.media.id, role: file.type.startsWith("audio/") ? "audio" : "source" }),
      });
      const attachedData = await attached.json();
      if (!attached.ok) throw new Error(attachedData.error || "Media terunggah tetapi gagal ditautkan ke project.");
      setProjectMedia(attachedData.media || []);
      if (file.type.startsWith("audio/")) await loadAudioLibrary();
      setNotice("Media tersimpan dan tertaut ke project.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload media gagal.");
    } finally { setUploading(false); }
  }

  function insertCaptionMarkup(before: string, after = before) {
    const field = captionRef.current;
    if (!field) return;
    const start = field.selectionStart;
    const end = field.selectionEnd;
    const selected = caption.slice(start, end);
    const replacement = before + (selected || "teks") + after;
    setCaption(caption.slice(0, start) + replacement + caption.slice(end));
    window.requestAnimationFrame(() => {
      field.focus();
      const cursor = start + before.length + (selected ? selected.length : 4);
      field.setSelectionRange(cursor, cursor);
    });
  }

  async function publishProject() {
    if (!active || busy || uploading) return;
    if (!window.confirm("Terbitkan project ini ke BLIN9 Feed? Project akan ditandai sebagai published.")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/creator/projects/${active.id}/publish`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: publishVisibility }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Project belum dapat diterbitkan.");
      setNotice("Project berhasil diterbitkan ke Feed.");
      setActive(null);
      setProjectMedia([]);
      await loadProjects();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Project belum dapat diterbitkan.");
    } finally {
      setBusy(false);
    }
  }

  async function attachAudioTrack(trackId: string) {
    if (!active) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/creator/projects/${active.id}/media`, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mediaId: trackId, role: "audio" }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Audio gagal ditambahkan.");
      setProjectMedia(data.media || []);
      setNotice("Audio ditambahkan dari My Audio Library.");
    } catch (e) { setError(e instanceof Error ? e.message : "Audio gagal ditambahkan."); }
    finally { setBusy(false); }
  }

  async function moveProjectMedia(mediaId: string, direction: -1 | 1) {
    if (!active || busy) return;
    const sourceItems = projectMedia.filter(item => item.role === "source");
    const index = sourceItems.findIndex(item => item.id === mediaId);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= sourceItems.length) return;
    const reordered = [...sourceItems];
    [reordered[index], reordered[nextIndex]] = [reordered[nextIndex], reordered[index]];
    setBusy(true);
    try {
      const response = await fetch(`/api/creator/projects/${active.id}/media`, {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaIds: reordered.map(item => item.id), role: "source" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Urutan media gagal diperbarui.");
      setProjectMedia(data.media || []);
      setNotice("Urutan media project diperbarui.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Urutan media gagal diperbarui.");
    } finally {
      setBusy(false);
    }
  }

  async function runAutoCut(mediaId: string) {
    if (!active || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/creator/projects/${active.id}/auto-cut`, {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Auto Cut gagal dimulai.");
      setNotice(data.status === "ready" ? data.message : "Auto Cut masuk antrean. Hasil akan tersedia setelah Media Processor aktif.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Auto Cut gagal dimulai.");
    } finally {
      setBusy(false);
    }
  }

  async function archiveProject() {
    if (!active) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/creator/projects/${active.id}`, { method: "DELETE", credentials: "same-origin" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Project tidak dapat diarsipkan.");
      setActive(null);
      setNotice("Project dipindahkan ke arsip.");
      await loadProjects();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Project tidak dapat diarsipkan.");
    } finally { setBusy(false); }
  }

  return (
    <section className="mb-7 rounded-3xl border border-cyan-300/15 bg-[#0c1422] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-cyan-300">BLIN9 Creator Workspace</p>
          <h2 className="mt-1 text-xl font-black">Project & saved drafts</h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-400">Simpan ide, naskah, dan caption dalam satu ruang. Draft tersimpan otomatis dan dapat dilanjutkan nanti.</p>
        </div>
        <button type="button" onClick={() => void createProject()} disabled={busy} className="rounded-xl bg-cyan-500 px-4 py-3 text-xs font-bold text-slate-950 disabled:opacity-50">＋ Project baru</button>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(220px,.75fr)_minmax(0,1.25fr)]">
        <div className="space-y-2">
          <p className="text-xs font-bold text-slate-300">Mulai dari format</p>
          <div className="grid grid-cols-2 gap-2">
            {FORMATS.map(item => (
              <button key={item.value} type="button" onClick={() => setFormat(item.value)} className={`rounded-xl border p-3 text-left ${format === item.value ? "border-cyan-300/50 bg-cyan-400/10" : "border-white/10 bg-white/[.02]"}`}>
                <span className="block text-xs font-bold">{item.label}</span>
                <span className="mt-1 block text-[10px] leading-4 text-slate-500">{item.detail}</span>
              </button>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between">
            <p className="text-xs font-bold text-slate-300">Draft tersimpan</p>
            <button type="button" onClick={() => void loadProjects()} className="text-[10px] text-cyan-300">Refresh</button>
          </div>
          {loading ? <p className="rounded-xl border border-white/10 p-3 text-xs text-slate-500">Memuat project…</p> :
            projects.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 p-3 text-xs text-slate-500">Belum ada draft. Buat project pertama untuk mulai berkarya.</p> :
            projects.map(project => (
              <button key={project.id} type="button" onClick={() => openProject(project)} className={`w-full rounded-xl border p-3 text-left ${active?.id === project.id ? "border-cyan-300/40 bg-cyan-400/10" : "border-white/10 bg-white/[.02]"}`}>
                <span className="block truncate text-xs font-bold">{project.title}</span>
                <span className="mt-1 block text-[10px] capitalize text-slate-500">{project.project_type} · {project.status} · v{project.version}</span>
              </button>
            ))}
        </div>

        <div className="min-h-[260px] rounded-2xl border border-white/10 bg-[#080f1c] p-4">
          {!active ? (
            <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center">
              <span className="text-3xl">✦</span>
              <p className="mt-3 text-sm font-bold">Ruang kerja creator</p>
              <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">Pilih draft di kiri atau buat project baru. Naskah dan caption akan disimpan pada akunmu.</p>
            </div>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">Editor draft</span>
                <span className="text-[10px] text-slate-500">{notice || "Perubahan tersimpan otomatis"}</span>
              </div>
              <input value={title} onChange={e => setTitle(e.target.value)} maxLength={200} placeholder="Nama project" disabled={active.status === "published"} className="mb-3 w-full rounded-xl border border-white/10 bg-white/[.03] px-3 py-3 text-sm font-bold outline-none focus:border-cyan-300/40" />
              <label className="mb-2 block text-[10px] font-bold uppercase tracking-wider text-slate-500">Naskah / ide</label>
              <textarea value={script} onChange={e => setScript(e.target.value)} disabled={active.status === "published"} maxLength={12000} rows={6} placeholder="Tulis alur video, poin cerita, atau susunan konten…" className="w-full resize-y rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs leading-6 outline-none focus:border-cyan-300/40" />
              <div className="mt-4 rounded-xl border border-white/10 bg-white/[.02] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><p className="text-xs font-bold">Media project</p><p className="mt-1 text-[10px] text-slate-500">Foto, video, atau audio tersimpan melalui Media Engine BLIN9.</p></div>
                  <label className={`cursor-pointer rounded-lg border border-cyan-300/20 px-3 py-2 text-[10px] font-bold text-cyan-200 ${uploading ? "pointer-events-none opacity-50" : ""}`}>
                    {uploading ? "Mengunggah…" : "＋ Tambah media"}
                    <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/aac" className="hidden" disabled={uploading || active.status === "published"} onChange={async e => { const selected = Array.from(e.target.files || []); e.target.value = ""; for (const file of selected) await uploadMedia(file); }} />
                  </label>
                </div>
                {projectMedia.length > 0 ? <div className="mt-3 space-y-2">{projectMedia.map(asset => <div key={asset.id} className="rounded-lg bg-black/20 p-3"><div className="flex items-center justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-semibold">{asset.original_filename}</p><p className="text-[10px] text-slate-500">{asset.media_type} · {Math.max(1, Math.round(asset.size_bytes / 1024))} KB</p></div><div className="flex shrink-0 items-center gap-1">{asset.role === "source" && <><button type="button" disabled={busy || projectMedia.filter(item => item.role === "source").findIndex(item => item.id === asset.id) === 0} onClick={() => void moveProjectMedia(asset.id, -1)} aria-label="Move media up" className="rounded border border-white/10 px-2 py-1 text-[10px] disabled:opacity-30">↑</button><button type="button" disabled={busy || projectMedia.filter(item => item.role === "source").findIndex(item => item.id === asset.id) === projectMedia.filter(item => item.role === "source").length - 1} onClick={() => void moveProjectMedia(asset.id, 1)} aria-label="Move media down" className="rounded border border-white/10 px-2 py-1 text-[10px] disabled:opacity-30">↓</button>{asset.media_type === "video" && <button type="button" disabled={busy} onClick={() => void runAutoCut(asset.id)} className="rounded border border-cyan-300/20 px-2 py-1 text-[10px] text-cyan-200 disabled:opacity-30">Auto Cut</button>}</>}<button type="button" onClick={async () => { const response = await fetch(`/api/creator/projects/${active.id}/media`, { method: "DELETE", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mediaId: asset.id, role: asset.role }) }); const data = await response.json(); if (response.ok) setProjectMedia(data.media || []); else setError(data.error || "Media gagal dilepas."); }} className="shrink-0 text-[10px] text-rose-200">Lepas</button></div></div>{asset.public_url && asset.media_type === "audio" && <audio src={asset.public_url} controls preload="metadata" className="mt-2 h-9 w-full" />}{asset.public_url && asset.media_type === "video" && <video src={asset.public_url} controls preload="metadata" className="mt-2 max-h-48 w-full rounded-lg bg-black" />}{asset.public_url && asset.media_type === "image" && <img src={asset.public_url} alt={asset.original_filename} loading="lazy" className="mt-2 max-h-40 max-w-full rounded-lg object-contain" />}</div>)}</div> : <p className="mt-3 text-[10px] text-slate-500">Belum ada media yang dilampirkan.</p>}
              </div>
              <div className="mt-4 rounded-xl border border-cyan-300/15 bg-cyan-300/[.035] p-3">
                <div className="flex items-center justify-between gap-2">
                  <div><p className="text-xs font-bold text-cyan-100">My Audio Library</p><p className="mt-1 text-[10px] text-slate-500">Audio yang pernah kamu unggah. Gunakan hanya musik/suara yang hak penggunaannya kamu miliki.</p></div>
                  <button type="button" onClick={() => void loadAudioLibrary()} className="text-[10px] text-cyan-200">Refresh</button>
                </div>
                {audioTracks.length === 0 ? <p className="mt-3 text-[10px] text-slate-500">Belum ada audio. Unggah file audio melalui Media Project untuk menambahkannya ke library.</p> : <div className="mt-3 space-y-2">{audioTracks.map(track => <div key={track.id} className="rounded-lg bg-black/20 p-2"><div className="flex items-center justify-between gap-2"><p className="min-w-0 truncate text-[10px] font-semibold">{track.original_filename}</p><button type="button" disabled={busy || active.status === "published" || projectMedia.some(item => item.id === track.id && item.role === "audio")} onClick={() => void attachAudioTrack(track.id)} className="shrink-0 rounded-md border border-cyan-300/20 px-2 py-1 text-[10px] text-cyan-100 disabled:opacity-40">{projectMedia.some(item => item.id === track.id && item.role === "audio") ? "Added" : "Add to project"}</button></div><audio src={track.public_url} controls preload="none" className="mt-2 h-8 w-full" /></div>)}</div>}
              </div>
              <label className="mb-2 mt-4 block text-[10px] font-bold uppercase tracking-wider text-slate-500">Caption / deskripsi</label>
              <div className="mb-2 flex flex-wrap gap-2">
                <button type="button" onClick={() => insertCaptionMarkup("**")} className="rounded-lg border border-white/10 px-3 py-2 text-[10px] font-black">B</button>
                <button type="button" onClick={() => insertCaptionMarkup("*")} className="rounded-lg border border-white/10 px-3 py-2 text-[10px] italic">I</button>
                <button type="button" onClick={() => insertCaptionMarkup("__")} className="rounded-lg border border-white/10 px-3 py-2 text-[10px] underline">U</button>
                <button type="button" onClick={() => insertCaptionMarkup("## ", "")} className="rounded-lg border border-white/10 px-3 py-2 text-[10px] font-bold">Heading</button>
                <button type="button" onClick={() => insertCaptionMarkup("• ", "")} className="rounded-lg border border-white/10 px-3 py-2 text-[10px]">List</button>
              </div>
              <textarea ref={captionRef} value={caption} onChange={e => setCaption(e.target.value)} disabled={active.status === "published"} maxLength={5000} rows={4} placeholder="Siapkan caption dengan judul, format teks, dan daftar…" className="w-full resize-y rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs leading-6 outline-none focus:border-cyan-300/40" />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[10px] text-slate-500">Draft pribadi · {notice || "Autosave aktif"}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <select aria-label="Visibilitas publikasi" value={publishVisibility} onChange={e => setPublishVisibility(e.target.value as "public" | "private")} className="rounded-lg border border-white/10 bg-[#091525] px-3 py-2 text-[10px] text-slate-200">
                    <option value="public">Public Feed</option>
                    <option value="private">Private</option>
                  </select>
                  <button type="button" onClick={() => void publishProject()} disabled={busy || uploading || active.status === "published"} className="rounded-lg bg-cyan-500 px-4 py-2 text-[10px] font-bold text-slate-950 disabled:opacity-50">{busy ? "Memproses…" : active.status === "published" ? "Sudah diterbitkan" : "Terbitkan ke Feed"}</button>
                  <button type="button" onClick={() => void archiveProject()} disabled={busy} className="rounded-lg border border-rose-300/20 px-3 py-2 text-[10px] text-rose-200 disabled:opacity-50">Arsipkan project</button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      {error && <p role="alert" className="mt-4 rounded-xl border border-rose-300/20 bg-rose-400/5 p-3 text-xs text-rose-200">{error}</p>}
    </section>
  );
}
