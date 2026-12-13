"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Post = {
  id: string | number; author_name: string | null; author_avatar_url?: string | null;
  content: string; title: string | null; created_at: string; published_at: string | null;
  media: Array<{ id: string; type: "image" | "video"; url: string }>;
  like_count: number; comment_count: number; share_count: number;
};

export default function FollowingFeedPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/api/feed?following=1", { credentials: "same-origin", cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.error || "Following Feed tidak dapat dimuat.");
        return Array.isArray(data.posts) ? data.posts : [];
      })
      .then(items => { if (active) setPosts(items); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : "Following Feed tidak dapat dimuat."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  return <main className="min-h-screen bg-[#070b14] px-4 py-6 pb-16 text-white sm:px-7"><div className="mx-auto max-w-4xl">
    <header className="mb-7 flex items-center justify-between border-b border-white/10 pb-4"><Link href="/feed" className="text-lg font-black">BLIN9<span className="text-blue-400">.</span></Link><div className="flex gap-2"><Link href="/chat" className="rounded-full border border-white/10 px-3 py-2 text-xs">Inbox</Link><Link href="/following" className="rounded-full border border-white/10 px-3 py-2 text-xs">Manage Following</Link></div></header>
    <p className="text-[10px] font-bold uppercase tracking-[.25em] text-cyan-300">YOUR NETWORK</p><h1 className="mt-2 text-3xl font-black">Following</h1><p className="mt-2 text-sm text-slate-400">Postingan publik terbaru dari creator yang kamu ikuti.</p>
    {error && <p role="alert" className="mt-5 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
    {loading ? <p className="py-16 text-center text-sm text-slate-400">Memuat postingan…</p> : posts.length === 0 ? <div className="mt-7 rounded-2xl border border-dashed border-white/15 p-10 text-center"><p className="font-semibold">Belum ada postingan dari akun yang kamu ikuti.</p><p className="mt-2 text-sm text-slate-400">Temukan creator dan ikuti akun mereka untuk melihat update di sini.</p><Link href="/connect" className="mt-4 inline-block rounded-xl bg-blue-600 px-4 py-3 text-xs font-bold">Temukan teman</Link></div> : <div className="mt-7 space-y-4">{posts.map(post => <article key={post.id} className="overflow-hidden rounded-2xl border border-white/10 bg-[#0c1422]"><div className="flex items-center gap-3 p-4"><div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-blue-500/15 text-sm font-bold">{post.author_avatar_url ? <img src={post.author_avatar_url} alt="" className="h-full w-full object-cover"/> : (post.author_name || "B").slice(0,1)}</div><div><p className="text-sm font-bold">{post.author_name || "BLIN9 Creator"}</p><p className="text-[10px] text-slate-500">{new Date(post.published_at || post.created_at).toLocaleString()}</p></div></div>
      {post.media?.map(media => <div key={media.id} className="bg-black">{media.type === "video" ? <video src={media.url} controls playsInline preload="metadata" className="max-h-[620px] w-full object-contain"/> : <img src={media.url} alt="Post media" loading="lazy" className="max-h-[620px] w-full object-contain"/>}</div>)}
      {(post.title || post.content) && <div className="px-4 py-3"><p className="text-sm font-bold">{post.title}</p><p className="whitespace-pre-wrap text-sm leading-6 text-slate-300">{post.content}</p></div>}
      <div className="flex items-center justify-between border-t border-white/10 px-4 py-3 text-[11px] text-slate-400"><span>♥ {post.like_count || 0} · Chat {post.comment_count || 0} · Share {post.share_count || 0}</span><Link href={"/feed#post-" + post.id} className="font-semibold text-cyan-300">Open post →</Link></div>
    </article>)}</div>}
    <nav className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t border-white/10 bg-[#070b14]/95 p-2 text-center text-[10px] backdrop-blur"><Link href="/feed" className="p-2">▣<br/>Feed</Link><Link href="/connect" className="p-2">♧<br/>Friends</Link><Link href="/creator-studio" className="p-2 text-cyan-300">+<br/>Create</Link><Link href="/live" className="p-2">●<br/>Live</Link><Link href="/chat" className="p-2">✉<br/>Inbox</Link></nav>
  </div></main>;
}
