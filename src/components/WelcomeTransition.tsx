"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function WelcomeTransition() {
  const router = useRouter();

  useEffect(() => {
    const timeout = window.setTimeout(() => router.replace("/feed"), 1700);
    return () => window.clearTimeout(timeout);
  }, [router]);

  return null;
}
