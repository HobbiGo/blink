"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function GlobalQuickAccess() {
  const pathname = usePathname();

  // Communication pages already provide their own workspace navigation.
  // Keep floating shortcuts off these pages so they never cover page content.
  if (
    !pathname ||
    pathname === "/" ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/register") ||
    pathname.startsWith("/feed") ||
    pathname.startsWith("/chat") ||
    pathname.startsWith("/meet") ||
    pathname.startsWith("/live") ||
    pathname.startsWith("/account") ||
    pathname.startsWith("/connect") ||
    pathname.startsWith("/following") ||
    pathname.startsWith("/notifications") ||
    pathname.startsWith("/settings") ||
    pathname.startsWith("/u/")
  ) {
    return null;
  }

  const showChat = true;
  const showMeet = true;
  const showLive = true;

  return (
    <nav
      aria-label="Quick communication access"
      className="blin9-quick-access fixed right-5 top-20 z-[1200] flex flex-row gap-2 max-md:top-16 max-md:right-3"
    >
      {showChat && (
        <Link
          href="/chat"
          aria-label="Open Chat inbox"
          title="Chat"
          className="blin9-quick-chat inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-blue-300/30 bg-slate-950/95 px-3 text-sm font-semibold text-blue-100 shadow-2xl shadow-blue-950/40 backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-blue-200/60 hover:bg-slate-900"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/></svg>
          <span>Chat</span>
        </Link>
      )}
      {showLive && (
        <Link
          href="/live"
          aria-label="Open BLIN9 Live"
          title="Live"
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-rose-300/30 bg-slate-950/95 px-3 text-sm font-semibold text-rose-100 shadow-2xl shadow-rose-950/40 backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-rose-200/60 hover:bg-slate-900"
        >
          <span aria-hidden="true" className="text-rose-400">●</span>
          <span>Live</span>
        </Link>
      )}
      {showMeet && (
        <Link
          href="/meet"
          aria-label="Open Meet"
          title="Meet"
          className="blin9-quick-meet inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-cyan-300/30 bg-slate-950/95 px-3 text-sm font-semibold text-cyan-100 shadow-2xl shadow-cyan-950/40 backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-cyan-200/60 hover:bg-slate-900"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/></svg>
          <span>Meet</span>
        </Link>
      )}
    </nav>
  );
}
