"use client";

import { useEffect } from "react";

export default function WelcomeTransition() {
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      window.location.replace("/feed");
    }, 1800);
    return () => window.clearTimeout(timeout);
  }, []);

  return null;
}
