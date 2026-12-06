"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function GlobalQuickAccess() {
  const pathname = usePathname();
  if (!pathname || pathname === "/" || pathname.startsWith("/login") || pathname.startsWith("/register")) return null;

  const showChat = !pathname.startsWith("/chat");
  const showMeet = !pathname.startsWith("/meet");

  return (
    <nav aria-label="Quick communication access" className="blin9-quick-access fixed right-5 top-4 z-[1200] flex flex-row gap-2 max-md:top-auto max-md:bottom-20 max-md:right-3">
      {showChat && (
        <Link
          href="/chat"
          aria-label="Open Chat inbox"
          className="blin9-quick-chat flex min-h-11 items-center gap-2 rounded-xl border border-blue-300/30 bg-slate-950/95 px-4 text-sm font-bold text-blue-100 shadow-2xl shadow-blue-950/40 backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-blue-200/60 hover:bg-slate-900"
        >
          <span aria-hidden="true" className="text-lg">✉</span>
          <span>Chat</span>
        </Link>
      )}
      {showMeet && (
        <Link
          href="/meet"
          aria-label="Open Meet"
          className="blin9-quick-meet flex min-h-11 items-center gap-2 rounded-xl border border-cyan-300/30 bg-slate-950/95 px-4 text-sm font-bold text-cyan-100 shadow-2xl shadow-cyan-950/40 backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-cyan-200/60 hover:bg-slate-900"
        >
          <span aria-hidden="true" className="text-lg">◉</span>
          <span>Meet</span>
        </Link>
      )}
    </nav>
  );
}
