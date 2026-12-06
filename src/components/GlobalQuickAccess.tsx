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
    pathname.startsWith("/meet")
  ) {
    return null;
  }

  const showChat = true;
  const showMeet = true;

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
          className="blin9-quick-chat grid h-10 w-10 place-items-center rounded-full border border-blue-300/30 bg-slate-950/95 text-base text-blue-100 shadow-2xl shadow-blue-950/40 backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-blue-200/60 hover:bg-slate-900"
        >
          <span aria-hidden="true">✉</span>
        </Link>
      )}
      {showMeet && (
        <Link
          href="/meet"
          aria-label="Open Meet"
          title="Meet"
          className="blin9-quick-meet grid h-10 w-10 place-items-center rounded-full border border-cyan-300/30 bg-slate-950/95 text-base text-cyan-100 shadow-2xl shadow-cyan-950/40 backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-cyan-200/60 hover:bg-slate-900"
        >
          <span aria-hidden="true">◉</span>
        </Link>
      )}
    </nav>
  );
}
