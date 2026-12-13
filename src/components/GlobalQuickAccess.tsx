"use server";

import Link from "next/link";
import { auth } from "@/lib/auth";

export default async function GlobalQuickAccess() {
  const session = await auth();

  // Communication shortcuts are available only to authenticated members.
  if (!session?.user) return null;

  return (
    <nav
      aria-label="Quick communication access"
      className="blin9-quick-access fixed right-5 top-20 z-[1200] flex flex-row gap-2 max-md:top-16 max-md:right-3"
    >
      <Link
        href="/chat"
        aria-label="Open Chat inbox"
        title="Chat"
        className="blin9-quick-chat inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-blue-300/30 bg-slate-950/95 px-3 text-sm font-semibold text-blue-100 shadow-2xl shadow-blue-950/40 backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-blue-200/60 hover:bg-slate-900"
      >
        <span>Chat</span>
      </Link>
      <Link
        href="/live"
        aria-label="Open BLIN9 Live"
        title="Live"
        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-rose-300/30 bg-slate-950/95 px-3 text-sm font-semibold text-rose-100 shadow-2xl shadow-rose-950/40 backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-rose-200/60 hover:bg-slate-900"
      >
        <span aria-hidden="true" className="text-rose-400">●</span>
        <span>Live</span>
      </Link>
      <Link
        href="/meet"
        aria-label="Open Meet"
        title="Meet"
        className="blin9-quick-meet inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-cyan-300/30 bg-slate-950/95 px-3 text-sm font-semibold text-cyan-100 shadow-2xl shadow-cyan-950/40 backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-cyan-200/60 hover:bg-slate-900"
      >
        <span>Meet</span>
      </Link>
    </nav>
  );
}
