"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Media = { id: string; url: string; type: string; mimeType?: string };
type Post = { id: string; title: string | null; content: string; created_at: string; published_at: string | null; media: Media[]; like_count: number; comment_count: number; share_count: number; viewer_liked: boolean; viewer_follows: boolean };
type Props = { userId: number; username: string; isOwner: boolean };

export default function PublicProfileFeed({ userId, username, isOwner }: Props) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [following, setFollowing] = useState(false);
  const [friendStatus, setFriendStatus] = useState<"none" | "sent" | "received" | "connected">("none");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/feed?authorId=" + userId + "&limit=20&offset=0", { credentials: "same-origin", cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.error || "Post creator tidak dapat dimuat.");
        setHasMore(Boolean(data.hasMore)); setNextOffset(Number(data.nextOffset || 0));
        return Array.isArray(data.posts) ? data.posts as Post[] : [];
      })
      .then(items => {
        if (!active) return;
        setPosts(items);
        setFollowing(Boolean(items.find(post => post.viewer_follows)?.viewer_follows));
        fetch("/api/follow", { credentials: "same-origin", cache: "no-store" })
          .then(response => response.ok ? response.json() : null)
          .then(data => {
            if (active && Array.isArray(data?.following)) {
              setFollowing(data.following.some((item: { target_type?: string; target_user_id?: number }) =>
                item.target_type === "personal" && Number(item.target_user_id) === userId
              ));
            }
          })
          .catch(() => undefined);
        fetch("/api/connect?view=discover&q=" + encodeURIComponent(username), { credentials: "same-origin", cache: "no-store" })
          .then(response => response.ok ? response.json() : null)
          .then(data => {
            const person = Array.isArray(data?.people) ? data.people.find((item: { user_id?: number }) => Number(item.user_id) === userId) : null;
            if (active && person) setFriendStatus(person.connection_status || "none");
          })
          .catch(() => undefined);
      })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : "Post creator tidak dapat dimuat."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId, username]);

  async function loadOlder() {
    setLoadingMore(true); setError("");
    try {
      const response = await fetch("/api/feed?authorId=" + userId + "&limit=20&offset=" + nextOffset, { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Post lama tidak dapat dimuat.");
      setPosts(current => [...current, ...(Array.isArray(data.posts) ? data.posts : [])]);
      setHasMore(Boolean(data.hasMore)); setNextOffset(Number(data.nextOffset || nextOffset));
    } catch (err) { setError(err instanceof Error ? err.message : "Post lama tidak dapat dimuat."); }
    finally { setLoadingMore(false); }
  }

  async function toggleFollow() {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/feed/engagement", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: following ? "unfollow" : "follow", targetType: "personal", targetUserId: userId }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Follow belum berhasil.");
      setFollowing(Boolean(data.following));
      setMessage(data.following ? "Kamu sekarang mengikuti creator ini." : "Kamu berhenti mengikuti creator ini.");
    } catch (err) { setError(err instanceof Error ? err.message : "Tidak dapat memperbarui Follow."); }
    finally { setBusy(false); }
  }

  async function sendFriendRequest() {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/connect", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: userId }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409 && String(data.error || "").toLowerCase().includes("already connected")) {
          setFriendStatus("connected");
          setMessage("Kamu sudah berteman dengan creator ini.");
          return;
        }
        if (response.status === 409) {
          setFriendStatus("sent");
          setMessage("Permintaan pertemanan sudah pernah dikirim.");
          return;
        }
        throw new Error(data.error || "Permintaan pertemanan belum berhasil.");
      }
      setFriendStatus("sent");
      setMessage("Permintaan pertemanan terkirim. Creator akan menerima notifikasi.");
    } catch (err) { setError(err instanceof Error ? err.message : "Tidak dapat mengirim permintaan pertemanan."); }
    finally { setBusy(false); }
  }

  async function startMessage() {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/chat", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "createDirect", username }),
      });
      const data = await response.json();
      if (!response.ok || !data.conversationId) throw new Error(data.error || "Pesan pribadi hanya tersedia setelah permintaan pertemanan diterima.");
      window.location.href = "/chat?conversationId=" + encodeURIComponent(data.conversationId);
    } catch (err) { setError(err instanceof Error ? err.message : "Tidak dapat membuka pesan."); }
    finally { setBusy(false); }
  }

  return <section className="mt-7">
    <div className="mb-4 flex items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.22em] text-cyan-300">Creator archive</p><h2 className="mt-1 text-xl font-bold">Postingan creator</h2><p className="mt-1 text-xs text-slate-500">Riwayat postingan publik, termasuk yang sudah lama.</p></div>{!isOwner && <div className="flex shrink-0 flex-wrap gap-2"><button disabled={busy} onClick={() => void toggleFollow()} className="rounded-full bg-blue-600 px-4 py-2.5 text-xs font-bold disabled:opacity-50">{busy ? "…" : following ? "Following ✓" : "+ Follow"}</button><button disabled={busy || friendStatus !== "none"} onClick={() => void sendFriendRequest()} className="rounded-full border border-white/15 px-4 py-2.5 text-xs font-bold disabled:opacity-50">{friendStatus === "connected" ? "Friends ✓" : friendStatus === "sent" ? "Request sent" : friendStatus === "received" ? "Request received" : "+ Add Friend"}</button><button disabled={busy || friendStatus !== "connected"} onClick={() => void startMessage()} className="rounded-full border border-white/15 px-4 py-2.5 text-xs font-bold disabled:opacity-50">Message</button></div>}</div>
    {message && <p role="status" className="mb-3 rounded-xl bg-emerald-400/10 p-3 text-xs text-emerald-200">{message}</p>}
    {error && <p role="alert" className="mb-3 rounded-xl bg-rose-400/10 p-3 text-xs text-rose-200">{error}</p>}
    {loading ? <p className="py-10 text-center text-sm text-slate-400">Memuat arsip…</p> : posts.length === 0 ? <div className="rounded-2xl border border-dashed border-white/15 p-9 text-center text-sm text-slate-400">Belum ada postingan publik.</div> : <div className="space-y-5">{posts.map(post => <article key={post.id} id={"post-" + post.id} className="overflow-hidden rounded-2xl border border-white/10 bg-[#0d1b2d]">
      {post.media?.map(media => <div key={media.id} className="bg-black">{media.type === "video" ? <video src={media.url} controls playsInline preload="metadata" className="max-h-[650px] w-full object-contain"/> : media.type === "audio" ? <div className="p-4"><p className="mb-2 text-xs text-slate-300">♫ Creator soundtrack</p><audio src={media.url} controls preload="metadata" className="w-full"/></div> : <img src={media.url} alt="Creator post" loading="lazy" className="max-h-[650px] w-full object-contain"/>}</div>)}
      {(post.title || post.content) && <div className="px-4 py-3"><p className="whitespace-pre-wrap text-sm leading-6 text-slate-200">{post.title ? <strong>{post.title}{"\n"}</strong> : null}{post.content}</p></div>}
      <div className="flex items-center justify-between gap-2 border-t border-white/10 px-4 py-3 text-xs text-slate-400"><span>{new Date(post.published_at || post.created_at).toLocaleDateString()}</span><span>♥ {post.like_count} · Chat {post.comment_count} · Share {post.share_count}</span></div>
    </article>)}</div>}
    {hasMore && <div className="mt-5 text-center"><button type="button" disabled={loadingMore} onClick={() => void loadOlder()} className="rounded-full border border-white/15 px-5 py-3 text-xs font-bold text-slate-200 disabled:opacity-50">{loadingMore ? "Memuat…" : "Lihat postingan lebih lama"}</button></div>}
  </section>;
}
