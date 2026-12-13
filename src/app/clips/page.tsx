"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

type ClipPost = {
  id: string | number;
  content: string;
  title: string | null;
  author_name: string | null;
  visibility?: "public" | "private";
  author_avatar_url?: string | null;
  media: Array<{ id: string; type: "image" | "video" | "audio"; url: string }>;
  like_count: number;
  comment_count: number;
  share_count: number;
};

function ClipVideo({ src }: { src: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  async function openFullscreen() {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (video.requestFullscreen) await video.requestFullscreen();
      else {
        const legacy = video as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
        legacy.webkitEnterFullscreen?.();
      }
    } catch { /* Native video controls remain available as a fallback. */ }
  }
  return <div className="relative flex h-full w-full items-center justify-center bg-black">
    <video ref={videoRef} src={src} controls playsInline preload="metadata" className="h-full max-h-full w-full object-contain" />
    <button type="button" onClick={() => void openFullscreen()} aria-label="Tampilkan video layar penuh" className="absolute right-3 top-3 z-10 rounded-full border border-white/20 bg-black/65 px-3 py-2 text-xs font-bold text-white backdrop-blur">⛶ Layar penuh</button>
  </div>;
}

export default function ClipsPage() {
  const [clips, setClips] = useState<ClipPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/api/feed", { credentials: "same-origin", cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.error || "Clips tidak dapat dimuat.");
        const posts: ClipPost[] = Array.isArray(data.posts) ? data.posts : [];
        return posts.filter(post => post.visibility !== "private" && Array.isArray(post.media) && post.media.some(media => media.type === "video"));
      })
      .then(items => { if (active) setClips(items); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : "Clips tidak dapat dimuat."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return <main className="flex h-[100svh] flex-col overflow-hidden bg-[#050912] text-white">
    <header className="z-20 flex shrink-0 items-center justify-between border-b border-white/10 bg-[#070b14]/95 px-4 py-3 backdrop-blur-xl">
      <div className="flex items-center gap-3"><Link href="/feed" className="text-lg font-black tracking-tight">BLIN9<span className="text-blue-400">.</span></Link><span className="h-4 w-px bg-white/15"/><div><p className="text-sm font-bold">Clips</p><p className="text-[10px] text-slate-400">Video & creator music</p></div></div>
      <Link href="/creator-studio" className="rounded-full bg-blue-600 px-4 py-2 text-xs font-bold">+ Create</Link>
    </header>

    {error && <p role="alert" className="mx-4 mt-3 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
    {loading ? <div className="flex flex-1 items-center justify-center text-sm text-slate-400">Memuat Clips…</div> : clips.length === 0 ? <div className="flex flex-1 flex-col items-center justify-center px-8 text-center"><p className="text-lg font-bold">Belum ada video publik.</p><p className="mt-2 max-w-xs text-sm text-slate-400">Video yang dipublikasikan ke Feed akan tampil di sini dengan caption dan musik.</p><Link href="/creator-studio" className="mt-5 rounded-xl bg-blue-600 px-5 py-3 text-xs font-bold">Buat video pertama</Link></div> : <div className="min-h-0 flex-1 snap-y snap-mandatory overflow-y-auto overscroll-contain">
      {clips.map(post => <article key={post.id} className="relative mx-auto flex min-h-full w-full max-w-3xl snap-start flex-col bg-[#080d17] sm:min-h-[calc(100svh-116px)] sm:my-3 sm:rounded-2xl sm:border sm:border-white/10">
        <div className="relative min-h-0 flex-1 bg-black sm:min-h-[65svh]">
          {post.media.filter(media => media.type === "video").map(media => <div key={media.id} className="h-full min-h-[58svh] sm:min-h-[65svh]"><ClipVideo src={media.url}/></div>)}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/85 to-transparent"/>
          <div className="absolute bottom-3 left-4 right-4 z-10">
            <p className="text-sm font-bold text-white">{post.author_name || "BLIN9 Creator"}</p>
            {(post.title || post.content) && <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm leading-5 text-white">{post.title ? post.title + (post.content ? " · " : "") : ""}{post.content}</p>}
          </div>
        </div>
        <div className="shrink-0 space-y-3 border-t border-white/10 bg-[#0b1422] px-4 py-3">
          <div className="flex items-center justify-between gap-3 text-xs text-slate-300"><span className="font-semibold">♥ {post.like_count || 0} <span className="mx-1 text-slate-600">·</span> Chat {post.comment_count || 0} <span className="mx-1 text-slate-600">·</span> Share {post.share_count || 0}</span><Link href={"/feed#post-" + post.id} className="shrink-0 font-semibold text-cyan-300">Buka postingan ↗</Link></div>
          {post.media.filter(media => media.type === "audio").map(media => <div key={media.id} className="rounded-xl border border-cyan-300/20 bg-cyan-300/[0.06] p-3">
            <div className="mb-2 flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-full bg-cyan-300/15 text-base text-cyan-200">♫</span><div><p className="text-xs font-bold text-cyan-100">Creator music / soundtrack</p><p className="text-[10px] text-slate-400">Audio terlampir pada postingan</p></div></div>
            <audio src={media.url} controls preload="metadata" className="h-9 w-full"/>
          </div>)}
        </div>
      </article>)}
    </div>}

    <nav className="z-30 grid shrink-0 grid-cols-5 border-t border-white/10 bg-[#070b14]/95 p-2 text-center text-[10px] backdrop-blur" aria-label="Main navigation">
      <Link href="/feed" className="p-1.5 text-slate-300"><span className="block text-lg">▣</span>Feed</Link>
      <Link href="/connect" className="p-1.5 text-slate-300"><span className="block text-lg">⌕</span>Discover</Link>
      <Link href="/creator-studio" className="p-1.5 text-cyan-300"><span className="block text-lg">＋</span>Create</Link>
      <Link href="/clips" className="p-1.5 text-slate-100"><span className="block text-lg">▤</span>Clips</Link>
      <Link href="/account" className="p-1.5 text-slate-300"><span className="block text-lg">◉</span>Profile</Link>
    </nav>
  </main>;
}
