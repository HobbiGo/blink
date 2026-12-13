"use client";

import { ReactNode } from "react";
import { usePathname } from "next/navigation";

export default function GlobalQuickAccessVisibility({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "";
  const isCommunicationScreen =
    pathname === "/live" || pathname.startsWith("/live/") ||
    pathname === "/chat" || pathname.startsWith("/chat/") ||
    pathname === "/meet" || pathname.startsWith("/meet/");

  if (isCommunicationScreen) return null;
  return <>{children}</>;
}
