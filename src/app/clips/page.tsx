"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type ClipPost = {
  id: string | number; content: string; title: string | null; author_name: string | null; visibility?: "public" | "private";
  author_avatar_url?: string | null; media: Array<{ id: string; type: "image" | "video" | "audio"; url: string }>;
  like_count: number; comment_count: number; share_count: number;
};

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
  return <main className="min-h-screen bg-[#070b14] px-4 py-6 pb-12 text-white sm:px-7"><div className="mx-auto max-w-6xl">
    <header className="mb-7 flex items-center justify-between border-b border-white/10 pb-4"><Link href="/feed" className="text-lg font-black">BLIN9<span className="text-blue-400">.</span></Link><Link href="/creator-studio" className="rounded-full bg-blue-600 px-4 py-2 text-xs font-bold">+ Create</Link></header>
    <p className="text-[10px] font-bold uppercase tracking-[.25em] text-cyan-300">BLIN9 VIDEO</p><h1 className="mt-2 text-3xl font-black">Clips</h1><p className="mt-2 text-sm text-slate-400">Video dari postingan publik komunitas BLIN9.</p>
    {error && <p role="alert" className="mt-5 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
    {loading ? <p className="py-16 text-center text-sm text-slate-400">Memuat Clips…</p> : clips.length === 0 ? <div className="mt-7 rounded-2xl border border-dashed border-white/15 p-12 text-center"><p className="font-semibold">Belum ada video publik.</p><p className="mt-2 text-sm text-slate-400">Video yang dipublikasikan ke Feed akan muncul di sini.</p><Link href="/feed?create=1" className="mt-4 inline-block rounded-xl bg-blue-600 px-4 py-3 text-xs font-bold">Buat video pertama</Link></div> : <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{clips.map(post => <article key={post.id} className="overflow-hidden rounded-2xl border border-white/10 bg-[#0c1422]"><div className="bg-black">{post.media.filter(m => m.type === "video").map(media => <video key={media.id} src={media.url} controls playsInline preload="metadata" className="aspect-[9/16] max-h-[520px] w-full object-contain" />)}{post.media.filter(m => m.type === "audio").map(media => <div key={media.id} className="p-3"><p className="mb-2 text-xs text-slate-300">♫ Soundtrack</p><audio src={media.url} controls preload="metadata" className="w-full"/></div>)}</div><div className="p-4"><p className="text-xs font-bold">{post.author_name || "BLIN9 Creator"}</p><p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm text-slate-300">{post.content || post.title}</p><div className="mt-3 flex gap-4 text-[11px] text-slate-500"><span>♥ {post.like_count || 0}</span><span>Chat {post.comment_count || 0}</span><span>↗ {post.share_count || 0}</span></div><Link href={"/feed#post-" + post.id} className="mt-3 inline-block text-xs font-semibold text-cyan-300">Open post →</Link></div></article>)}</div>}
    <nav className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t border-white/10 bg-[#070b14]/95 p-2 text-center text-[10px] backdrop-blur"><Link href="/feed" className="p-2">▣<br/>Feed</Link><Link href="/connect" className="p-2">♧<br/>Friends</Link><Link href="/creator-studio" className="p-2 text-cyan-300">+<br/>Create</Link><Link href="/chat" className="p-2">✉<br/>Inbox</Link><Link href="/account" className="p-2">◉<br/>Profile</Link></nav>
  </div></main>;
}
