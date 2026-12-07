"use client";

import { useCallback, useEffect, useState } from "react";
import { useGlobalLanguage } from "@/components/GlobalLanguageProvider";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Person = {
  user_id: number;
  public_id: string;
  is_following?: boolean;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
  headline: string | null;
  country: string | null;
  city: string | null;
  connection_status?: "none" | "sent" | "received" | "connected";
};

type View = "discover" | "incoming" | "outgoing" | "connections";

const views: { id: View; label: string }[] = [
  { id: "discover", label: "Discover" },
  { id: "incoming", label: "Received" },
  { id: "outgoing", label: "Sent" },
  { id: "connections", label: "My connections" },
];

export default function ConnectPage() {
  const { t } = useGlobalLanguage();
  const router = useRouter();
  const [view, setView] = useState<View>("discover");
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<number | null>(null);

  async function startConversation(person: Person) {
    if (!person.username) {
      setError("This connection does not have a BLIN9 username yet.");
      return;
    }
    setBusyId(person.user_id);
    setError("");
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "createDirect", username: person.username }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to open the inbox.");
      router.push("/chat?conversationId=" + encodeURIComponent(data.conversationId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to open the inbox.");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleFollow(person: Person) {
    setBusyId(person.user_id); setError(""); setMessage("");
    try {
      const response = await fetch("/api/follow", { method: person.is_following ? "DELETE" : "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetType: "personal", publicId: person.public_id }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || "Unable to update Follow.");
      setMessage(person.is_following ? "Unfollowed." : "Following this profile."); await load(view, query);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to update Follow."); }
    finally { setBusyId(null); }
  }

  const load = useCallback(async (selectedView: View, search: string) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ view: selectedView });
      if (selectedView === "discover" && search.trim()) params.set("q", search.trim());
      const response = await fetch(`/api/connect?${params.toString()}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load connections.");
      setPeople(Array.isArray(data.people) ? data.people : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load Connect.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const requestedView = new URLSearchParams(window.location.search).get("view");
    if (requestedView === "incoming" || requestedView === "outgoing" || requestedView === "connections" || requestedView === "discover") {
      setView(requestedView);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => load(view, query), 250);
    return () => window.clearTimeout(timer);
  }, [view, query, load]);

  async function mutate(person: Person, method: "POST" | "PATCH" | "DELETE", action?: "accept" | "decline" | "remove") {
    setBusyId(person.user_id);
    setError("");
    setMessage("");
    try {
      const url = method === "DELETE"
        ? `/api/connect?targetUserId=${person.user_id}${action ? `&action=${action}` : ""}`
        : "/api/connect";
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: method === "DELETE" ? undefined : JSON.stringify(
          method === "POST" ? { targetUserId: person.user_id } : { targetUserId: person.user_id, action }
        ),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Action failed.");
      setMessage(data.message || "Updated.");
      await load(view, query);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="blin9-connect-page min-h-screen bg-[#070b14] px-4 pb-12 pt-6 text-white sm:px-7 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <Link href="/" className="text-2xl font-black tracking-tight">BLIN9<span className="text-blue-400">.</span></Link>
          <nav className="flex flex-wrap items-center gap-2 text-sm text-slate-300">
            <Link className="rounded-full px-3 py-2 hover:bg-white/5" href="/dashboard">Home</Link>
            <Link className="rounded-full px-3 py-2 hover:bg-white/5" href="/feed">Feed</Link>
            <Link className="rounded-full bg-blue-500/15 px-3 py-2 text-blue-200" href="/connect">Connect</Link>
            <Link className="rounded-full px-3 py-2 hover:bg-white/5" href="/following">Following</Link>
            <Link className="rounded-full px-3 py-2 hover:bg-white/5" href="/account">Account</Link>
            <Link className="rounded-full px-3 py-2 hover:bg-white/5" href="/companies">Companies</Link>
            <Link className="rounded-full px-3 py-2 hover:bg-white/5" href="/circle">Circle</Link>
            <Link className="rounded-full px-3 py-2 hover:bg-white/5" href="/hub">Hub</Link>
          </nav>
        </header>

        <section className="blin9-connect-hero relative overflow-hidden rounded-3xl border border-blue-300/15 bg-gradient-to-br from-[#102440] via-[#0d1a2b] to-[#0a1421] p-6 sm:p-9">
          <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-blue-500/15 blur-3xl" />
          <p className="text-xs font-bold tracking-[0.22em] text-cyan-300">BLIN9 NETWORK</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl">{t("connect")}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">
            Discover professionals, send connection requests, and manage your business network in one place.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs text-slate-300">Professional discovery</span>
            <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs text-slate-300">Connection requests</span>
            <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs text-slate-300">Privacy-aware profiles</span>
          </div>
        </section>

        <section className="blin9-connect-panel mt-7 rounded-3xl border border-white/10 bg-[#0d1726] p-4 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2">
              {views.map((item) => (
                <button key={item.id} type="button" onClick={() => setView(item.id)}
                  className={`rounded-full px-4 py-2.5 text-sm font-semibold transition ${view === item.id ? "bg-blue-500 text-white" : "border border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]"}`}>
                  {item.label}
                </button>
              ))}
            </div>
            {view === "discover" && (
              <input value={query} onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, role, city, or country..."
                className="w-full rounded-xl border border-white/10 bg-[#081321] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-blue-400 lg:max-w-sm" />
            )}
          </div>

          {message && <p role="status" className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200">{message}</p>}
          {error && <p role="alert" className="mt-4 rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{error}</p>}

          {loading ? (
            <div className="grid gap-3 py-10 sm:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3].map((item) => <div key={item} className="h-44 animate-pulse rounded-2xl bg-white/5" />)}
            </div>
          ) : people.length === 0 ? (
            <div className="py-16 text-center">
              <div className="text-3xl text-slate-500">◎</div>
              <h2 className="mt-3 text-lg font-semibold">No members found</h2>
              <p className="mt-2 text-sm text-slate-400">Try another search or check this list again later.</p>
            </div>
          ) : (
            <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {people.map((person) => {
                const name = person.full_name?.trim() || person.username || "BLIN9 Member";
                const location = [person.city, person.country].filter(Boolean).join(", ");
                const status = person.connection_status;
                return (
                  <article key={person.user_id} className="blin9-connect-card flex min-w-0 flex-col rounded-2xl border border-white/10 bg-[#101e30] p-5 transition hover:border-blue-400/30">
                    <div className="flex items-start gap-3">
                      {person.avatar_url ? (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={person.avatar_url} alt="" className="h-12 w-12 rounded-full border border-white/10 object-cover" />
                        </>
                      ) : (
                        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-blue-500 to-cyan-400 font-bold">{name.slice(0, 1).toUpperCase()}</div>
                      )}
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate font-semibold">{name}</h2>
                        {person.username && <p className="text-xs text-slate-400">@{person.username}</p>}
                      </div>
                    </div>
                    {person.headline && <p className="mt-4 line-clamp-2 text-sm leading-6 text-slate-300">{person.headline}</p>}
                    {location && <p className="mt-2 text-xs text-slate-500">{location}</p>}
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-5">
                      {person.username ? <Link href={`/u/${encodeURIComponent(person.username)}`} className="text-sm font-semibold text-cyan-300 hover:text-white">View profile ↗</Link> : <span />}
                      {view === "discover" && (
                        <button type="button" disabled={busyId === person.user_id || status !== "none"}
                          onClick={() => mutate(person, "POST")}
                          className="rounded-full bg-blue-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-blue-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300">
                          {busyId === person.user_id ? "Please wait..." : status === "connected" ? "Connected" : status === "sent" ? "Request sent" : status === "received" ? "Respond in Received" : "Connect +"}
                        </button>
                      )}
                      {view === "discover" && <button type="button" disabled={busyId === person.user_id} onClick={() => void toggleFollow(person)} className="rounded-full border border-cyan-400/30 px-3 py-2 text-xs font-semibold text-cyan-200 disabled:opacity-50">{person.is_following ? "Following" : "Follow"}</button>}
                      {view === "incoming" && (
                        <div className="flex gap-2">
                          <button type="button" disabled={busyId === person.user_id} onClick={() => mutate(person, "PATCH", "accept")} className="rounded-full bg-blue-500 px-3 py-2 text-xs font-bold disabled:opacity-50">Accept</button>
                          <button type="button" disabled={busyId === person.user_id} onClick={() => mutate(person, "PATCH", "decline")} className="rounded-full border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 disabled:opacity-50">Decline</button>
                        </div>
                      )}
                      {view === "outgoing" && (
                        <button type="button" disabled={busyId === person.user_id} onClick={() => mutate(person, "DELETE")} className="rounded-full border border-white/10 px-3 py-2 text-xs text-slate-300 disabled:opacity-50">Cancel request</button>
                      )}
                      {view === "connections" && (
                        <div className="flex items-center gap-2">
                          <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200">Connected</span>
                          <button type="button" disabled={busyId === person.user_id} onClick={() => void toggleFollow(person)} className="blin9-connect-follow">{person.is_following ? "Following" : "Follow"}</button>
                          <button type="button" disabled={busyId === person.user_id} onClick={() => void startConversation(person)} className="rounded-full bg-blue-500 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{busyId === person.user_id ? "Opening..." : "Message"}</button>
                          {confirmRemoveId === person.user_id ? <div className="blin9-remove-confirm"><span>Remove this connection? You can reconnect later.</span><button type="button" disabled={busyId === person.user_id} onClick={() => { setConfirmRemoveId(null); void mutate(person, "DELETE", "remove"); }}>Confirm</button><button type="button" onClick={() => setConfirmRemoveId(null)}>Keep</button></div> : <button type="button" disabled={busyId === person.user_id} onClick={() => setConfirmRemoveId(person.user_id)} className="blin9-connect-remove">Remove</button>}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
        <footer className="mt-8 flex flex-wrap justify-between gap-3 text-xs text-slate-500">
          <span>BLIN9 · CONNECT BEYOND BOUNDARIES</span>
          <span>Professional networking</span>
        </footer>
      </div>
    </main>
  );
}
