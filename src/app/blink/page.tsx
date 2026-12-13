"use client";

import React, { useEffect, useState } from "react";
import VerticalFeed from "@/components/blink/VerticalFeed";
import MediaPostComposer from "@/components/blink/MediaPostComposer";
import LiveStage from "@/components/blink/LiveStage";

type ActiveTab = "feed" | "composer" | "live";

export default function BlinkPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("feed");
  const [feedRefreshKey, setFeedRefreshKey] = useState<number>(0);
  const [currentUserId, setCurrentUserId] = useState<number | string | null>(
    null
  );

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        const uid = data?.user?.id ?? null;
        setCurrentUserId(uid);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handlePostSuccess = () => {
    setFeedRefreshKey((prev) => prev + 1);
    setActiveTab("feed");
  };

  return (
    <main className="min-h-dvh bg-neutral-950 px-2 py-3 text-white sm:px-4">
      <div className="mx-auto max-w-md">
        {activeTab === "feed" && (
          <VerticalFeed
            key={feedRefreshKey}
            onOpenComposer={() => setActiveTab("composer")}
            onOpenLive={() => setActiveTab("live")}
          />
        )}

        {activeTab === "composer" && (
          <div className="flex min-h-[calc(100dvh-2rem)] items-center">
            <MediaPostComposer
              onSuccess={handlePostSuccess}
              onClose={() => setActiveTab("feed")}
            />
          </div>
        )}

        {activeTab === "live" && (
          <LiveStage
            currentUserId={currentUserId}
            onClose={() => setActiveTab("feed")}
          />
        )}
      </div>
    </main>
  );
}
