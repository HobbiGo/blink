"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";

interface HealthResponse {
  service: string;
  timestamp: string;
  dbConnected: boolean;
  dbError: string | null;
  env: Record<string, boolean>;
}

export default function BlinkCheckPage() {
  const [data, setData] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function runCheck() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/blink/health", { cache: "no-store" });
      const json = (await res.json()) as HealthResponse;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch health");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    runCheck();
  }, []);

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100 p-4 sm:p-6">
      <div className="mx-auto max-w-xl space-y-5">
        <header className="flex items-center justify-between border-b border-neutral-800 pb-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-emerald-400">
              BLINK Deployment Check
            </p>
            <h1 className="text-xl font-semibold">System & Module Readiness</h1>
          </div>
          <button
            type="button"
            onClick={runCheck}
            className="rounded-lg bg-emerald-500 px-3.5 py-2 text-sm font-medium text-neutral-950 hover:bg-emerald-400 transition"
          >
            {loading ? "Checking..." : "Re-check"}
          </button>
        </header>

        <section className="grid grid-cols-2 gap-2.5">
          <Link
            href="/blink"
            className="rounded-xl border border-neutral-800 bg-neutral-900 p-3.5 hover:border-emerald-500/60 transition"
          >
            <div className="text-sm font-semibold">Buka /blink</div>
            <div className="text-xs text-neutral-400 mt-0.5">
              Feed, Post Composer & Live
            </div>
          </Link>
          <Link
            href="/"
            className="rounded-xl border border-neutral-800 bg-neutral-900 p-3.5 hover:border-neutral-700 transition"
          >
            <div className="text-sm font-semibold">Halaman Utama</div>
            <div className="text-xs text-neutral-400 mt-0.5">
              Kembali ke root app
            </div>
          </Link>
        </section>

        {error && (
          <div className="rounded-xl border border-red-500/40 bg-red-950/40 p-4 text-sm text-red-200">
            {error}
          </div>
        )}

        {data && (
          <section className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900/80 p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-neutral-300">
                PostgreSQL Status
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  data.dbConnected
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-red-500/20 text-red-300"
                }`}
              >
                {data.dbConnected ? "CONNECTED" : "DISCONNECTED"}
              </span>
            </div>

            {data.dbError && (
              <p className="text-xs text-red-300 bg-red-950/50 rounded-lg p-2.5">
                {data.dbError}
              </p>
            )}

            <div className="border-t border-neutral-800 pt-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2.5">
                Environment Flags
              </h2>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {Object.entries(data.env).map(([key, ok]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between rounded-lg bg-neutral-950 px-3 py-2 border border-neutral-800/80"
                  >
                    <span className="truncate pr-2 text-neutral-300">{key}</span>
                    <span className={ok ? "text-emerald-400" : "text-amber-400"}>
                      {ok ? "OK" : "MISSING"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
