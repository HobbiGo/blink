"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Blin9Logo from "@/components/Blin9Logo";

type Notice = {
  id: number;
  event_type: string;
  title: string;
  body: string | null;
  action_url: string | null;
  created_at: string;
  read_at: string | null;
};

export default function NotificationsPage() {
  const [items, setItems] = useState<Notice[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load notifications.");
      setItems(Array.isArray(data.notifications) ? data.notifications : []);
      setUnread(Number(data.unreadCount) || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load notifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function update(id: number | null, action: "read" | "read_all") {
    setError("");
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id === null ? { action } : { id, action }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update notification.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update notification.");
    }
  }

  return (
    <main className="blin9-notifications-page min-h-screen bg-[#070b14] px-4 py-6 text-white sm:px-7 lg:px-10">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <Link href="/feed" aria-label="BLIN9 home" className="rounded-xl border border-blue-300/15 bg-[#101d30] px-4 py-3 shadow-lg shadow-blue-950/20"><Blin9Logo className="text-2xl" /></Link>
          <nav className="flex flex-wrap gap-2 text-sm text-slate-300">
            
            <Link href="/feed" className="rounded-full px-3 py-2 hover:bg-white/5">Feed</Link>
            <Link href="/connect" className="rounded-full px-3 py-2 hover:bg-white/5">Connect</Link>
            <Link href="/account" className="rounded-full px-3 py-2 hover:bg-white/5">Account</Link>
          </nav>
        </header>
        <section className="rounded-3xl border border-white/10 bg-[#0d1726] p-5 sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold tracking-[0.22em] text-cyan-300">BLIN9 ACTIVITY</p>
              <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Notifications</h1>
              <p className="mt-2 text-sm text-slate-400">{unread} unread notifications</p>
            </div>
            <button type="button" disabled={unread === 0} onClick={() => update(null, "read_all")}
              className="rounded-full border border-white/15 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/5 disabled:opacity-40">
              Mark all as read
            </button>
          </div>
          {error && <p role="alert" className="mt-5 rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-sm text-rose-200">{error}</p>}
          {loading ? <div className="py-14 text-center text-sm text-slate-400">Loading notifications...</div> :
            items.length === 0 ? <div className="py-16 text-center"><p className="text-lg font-semibold">You’re all caught up</p><p className="mt-2 text-sm text-slate-400">New activity from your BLIN9 social network will appear here.</p></div> :
            <div className="mt-7 divide-y divide-white/10">
              {items.map((item) => (
                <article key={item.id} className={"flex flex-col gap-3 py-5 sm:flex-row sm:items-start sm:justify-between " + (item.read_at ? "opacity-75" : "")}>
                  <div className="flex min-w-0 gap-3">
                    <span className={"mt-1 h-2.5 w-2.5 shrink-0 rounded-full " + (item.read_at ? "bg-slate-600" : "bg-cyan-400")} />
                    <div className="min-w-0">
                      <h2 className="font-semibold">{item.title}</h2>
                      {item.body && <p className="mt-1 text-sm leading-6 text-slate-300">{item.body}</p>}
                      <p className="mt-2 text-xs text-slate-500">{new Date(item.created_at).toLocaleString()}</p>
                      {item.action_url && <Link href={item.action_url} className="mt-3 inline-block text-sm font-semibold text-cyan-300 hover:text-white">Open activity ↗</Link>}
                    </div>
                  </div>
                  {!item.read_at && <button type="button" onClick={() => update(item.id, "read")} className="self-start rounded-full border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5">Mark read</button>}
                </article>
              ))}
            </div>}
        </section>
      </div>
    </main>
  );
}
