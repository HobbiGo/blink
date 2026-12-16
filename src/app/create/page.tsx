"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Mode = "text" | "image" | "video";

export default function CreatePostPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("text");
  const [content, setContent] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [previews, setPreviews] = useState<Array<{ file: File; url: string }>>([]);

  useEffect(() => {
    const next = files.map(file => ({ file, url: URL.createObjectURL(file) }));
    setPreviews(next);
    return () => next.forEach(item => URL.revokeObjectURL(item.url));
  }, [files]);

  function chooseMode(next: Mode) {
    setMode(next);
    setFiles([]);
    setError("");
  }

  function onFilesSelected(list: FileList | null) {
    const selected = Array.from(list || []);
    const expected = mode === "image" ? selected.every(file => file.type.startsWith("image/")) : selected.every(file => file.type.startsWith("video/"));
    const maxBytes = mode === "image" ? 10 * 1024 * 1024 : 100 * 1024 * 1024;
    if (!expected || selected.some(file => file.size <= 0 || file.size > maxBytes) || selected.length > 5) {
      setError(mode === "image" ? "Pilih maksimal 5 foto, masing-masing maksimal 10 MB." : "Pilih maksimal 5 video, masing-masing maksimal 100 MB.");
      setFiles([]);
      return;
    }
    setFiles(selected);
    setError("");
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim() && files.length === 0) {
      setError("Tulis cerita atau lampirkan media terlebih dahulu.");
      return;
    }
    if (!accepted) {
      setError("Setujui Panduan Komunitas sebelum menerbitkan.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("Menyiapkan postingan…");
    try {
      const account = await fetch("/api/account/switch", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "personal" }),
      });
      const accountData = await account.json().catch(() => ({}));
      if (!account.ok || !accountData.success) throw new Error(accountData.error || "Personal Account belum dapat diaktifkan.");

      const mediaIds: string[] = [];
      for (const file of files) {
        const prepared = await fetch("/api/media/upload", {
          method: "POST", credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileName: file.name, mimeType: file.type, sizeBytes: file.size, category: "feed" }),
        });
        const preparedData = await prepared.json();
        if (!prepared.ok || !preparedData.success || !preparedData.upload) throw new Error(preparedData.error || "Upload media tidak dapat dimulai.");

        let stored: Response;
        try {
          stored = await fetch(preparedData.upload.uploadUrl, {
            method: "PUT", mode: "cors", headers: preparedData.upload.headers, body: file,
          });
        } catch {
          throw new Error("Browser tidak dapat menghubungi Cloudflare R2. Periksa CORS Preview lalu coba lagi.");
        }
        if (!stored.ok) throw new Error("Upload media gagal (HTTP " + stored.status + ").");

        const completed = await fetch("/api/media/complete", {
          method: "POST", credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mediaId: preparedData.upload.mediaId,
            objectKey: preparedData.upload.objectKey,
            fileName: file.name, mimeType: file.type, sizeBytes: file.size, category: "feed",
          }),
        });
        const completedData = await completed.json();
        if (!completed.ok || !completedData.success || !completedData.media?.id) throw new Error(completedData.error || "Verifikasi media gagal.");
        mediaIds.push(completedData.media.id);
      }

      const response = await fetch("/api/feed", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: content.trim(), publisherType: "personal",
          destinations: visibility === "public" ? ["public"] : [],
          visibility, includeCompanySpace: false, mediaIds, mediaLayout: "auto",
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.error || "Postingan gagal diterbitkan (HTTP " + response.status + ").");

      setNotice("Postingan berhasil diterbitkan.");
      router.replace("/feed");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Postingan belum dapat diterbitkan.");
      setNotice("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-[100svh] bg-[#080e19] px-4 pb-10 pt-4 text-[#f2efe9] sm:px-7">
      <div className="mx-auto max-w-2xl">
        <header className="mb-6 flex items-center justify-between border-b border-white/10 pb-4">
          <Link href="/feed" className="text-lg font-black tracking-tight">BLIN9<span className="text-rose-400">.</span></Link>
          <Link href="/feed" className="hidden rounded-full border border-white/15 px-4 py-2 text-xs text-slate-300 sm:inline-flex">← Kembali ke Feed</Link>
        </header>

        <div className="mb-6">
          <p className="text-[10px] font-bold uppercase tracking-[.24em] text-slate-400">BLIN9 · CREATE</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight">Create Post</h1>
          <p className="mt-2 text-sm text-slate-400">Buat satu postingan untuk Feed. Pilih format, siapkan konten, lalu terbitkan.</p>
        </div>

        <form onSubmit={publish} className="space-y-5">
          <section className="rounded-2xl border border-white/10 bg-[#101b2d] p-4 sm:p-5">
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Format postingan">
              {([
                ["text", "Teks", "Aa"],
                ["image", "Foto", "▧"],
                ["video", "Video", "▶"],
              ] as const).map(([value, label, icon]) => (
                <button key={value} type="button" onClick={() => chooseMode(value)}
                  aria-pressed={mode === value}
                  className={"rounded-xl border px-3 py-3 text-sm font-bold transition " + (mode === value ? "border-slate-300/40 bg-slate-300/10 text-white" : "border-white/10 bg-black/10 text-slate-400")}>
                  <span className="mr-2 text-lg">{icon}</span>{label}
                </button>
              ))}
            </div>

            <label className="mt-5 block text-xs font-bold text-slate-300" htmlFor="post-content">Cerita / caption</label>
            <textarea id="post-content" value={content} onChange={event => setContent(event.target.value)}
              rows={6} maxLength={5000} placeholder="Apa yang ingin kamu bagikan?"
              className="mt-2 w-full resize-y rounded-xl border border-white/10 bg-[#080f1c] p-4 text-sm leading-6 text-white outline-none placeholder:text-slate-600 focus:border-slate-400/50" />

            {mode !== "text" && (
              <div className="mt-4">
                <label htmlFor="post-media" className="block cursor-pointer rounded-xl border border-dashed border-white/20 bg-black/10 p-5 text-center hover:border-slate-300/40">
                  <span className="block text-2xl">{mode === "image" ? "▧" : "▶"}</span>
                  <span className="mt-2 block text-sm font-bold">{mode === "image" ? "Pilih foto" : "Pilih video"}</span>
                  <span className="mt-1 block text-xs text-slate-500">{mode === "image" ? "Maksimal 8 file · 10 MB per foto" : "Maksimal 8 file · 100 MB per video"}</span>
                </label>
                <input id="post-media" type="file" accept={mode === "image" ? "image/jpeg,image/png,image/webp" : "video/mp4,video/webm,video/quicktime"}
                  multiple className="sr-only" onChange={event => onFilesSelected(event.target.files)} />
                {previews.length > 0 && <div className="mt-3 grid grid-cols-2 gap-3">
                  {previews.map(({ file, url }) => <div key={file.name + file.lastModified} className="overflow-hidden rounded-xl border border-white/10 bg-black/30">
                    {file.type.startsWith("image/") ? <img src={url} alt={file.name} className="h-36 w-full object-cover" /> : <video src={url} controls playsInline className="h-36 w-full object-contain" />}
                    <p className="truncate px-2 py-2 text-[10px] text-slate-400">{file.name}</p>
                  </div>)}
                </div>}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#101b2d] p-4 sm:p-5">
            <p className="mb-3 text-xs font-bold text-slate-300">Siapa yang dapat melihat?</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setVisibility("public")} className={"rounded-full px-4 py-2 text-xs font-bold " + (visibility === "public" ? "bg-slate-200 text-slate-900" : "border border-white/10 text-slate-400")}>Public</button>
              <button type="button" onClick={() => setVisibility("private")} className={"rounded-full px-4 py-2 text-xs font-bold " + (visibility === "private" ? "bg-slate-200 text-slate-900" : "border border-white/10 text-slate-400")}>Private</button>
            </div>
            <label className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-400">
              <input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} className="mt-1 accent-slate-300" />
              <span>Saya telah membaca dan menyetujui Panduan Komunitas BLIN9.</span>
            </label>
          </section>

          {error && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</p>}
          {notice && <p role="status" className="text-xs text-slate-300">{notice}</p>}
          <div className="flex gap-3">
            <Link href="/feed" className="flex-1 rounded-xl border border-white/15 px-4 py-3 text-center text-xs font-bold text-slate-300">Batal</Link>
            <button type="submit" disabled={busy || (!content.trim() && files.length === 0) || !accepted}
              className="flex-1 rounded-xl bg-[#d4dbe5] px-4 py-3 text-xs font-black text-[#101827] disabled:cursor-not-allowed disabled:opacity-40">
              {busy ? "Menerbitkan…" : "Terbitkan Post"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
