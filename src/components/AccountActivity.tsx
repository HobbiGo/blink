"use client";

import { useCallback, useEffect, useState } from "react";

type ActivityRow = {
  id?: string | number;
  user_id?: string | number;
  name?: string | null;
  title?: string | null;
  content?: string | null;
  gift_label?: string | null;
  points?: number | string | null;
  creator_name?: string | null;
  sender_name?: string | null;
  created_at?: string | null;
};

type ActivityData = {
  following: ActivityRow[];
  loved: ActivityRow[];
  giftsSent: ActivityRow[];
  giftsReceived: ActivityRow[];
};

type ActivityState = "loading" | "ready" | "error";

const emptyActivity: ActivityData = {
  following: [],
  loved: [],
  giftsSent: [],
  giftsReceived: [],
};

function rows(value: unknown): ActivityRow[] {
  return Array.isArray(value) ? value.filter(
    (item): item is ActivityRow => Boolean(item) && typeof item === "object",
  ) : [];
}

function activityLabel(row: ActivityRow, group: string) {
  if (group === "following") return row.name || "Akun Personal";
  if (group === "loved") return row.title || row.content || "Postingan";
  const points = Number(row.points || 0).toLocaleString("id-ID");
  const person = group === "sent" ? row.creator_name : row.sender_name;
  return [row.gift_label || "Gift", points + " poin", person || "BLIN9 Member"].join(" · ");
}

export default function AccountActivity() {
  const [data, setData] = useState<ActivityData>(emptyActivity);
  const [state, setState] = useState<ActivityState>("loading");

  const loadActivity = useCallback(async (signal?: AbortSignal) => {
    setState("loading");
    try {
      const response = await fetch("/api/account/activity", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        signal,
      });
      const payload: unknown = await response.json();
      if (!response.ok || !payload || typeof payload !== "object") {
        throw new Error("Aktivitas akun belum dapat dimuat.");
      }
      const value = payload as Record<string, unknown>;
      if (value.error) throw new Error(String(value.error));
      setData({
        following: rows(value.following),
        loved: rows(value.loved),
        giftsSent: rows(value.giftsSent),
        giftsReceived: rows(value.giftsReceived),
      });
      setState("ready");
    } catch {
      if (!signal?.aborted) setState("error");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadActivity(controller.signal);
    return () => controller.abort();
  }, [loadActivity]);

  const groups: Array<{ key: keyof ActivityData; label: string; format: string }> = [
    { key: "following", label: "Following", format: "following" },
    { key: "loved", label: "Loved / Liked", format: "loved" },
    { key: "giftsSent", label: "Gift terkirim", format: "sent" },
    { key: "giftsReceived", label: "Gift diterima", format: "received" },
  ];

  return (
    <section className="mb-5 rounded-xl border border-white/10 bg-[#101a2e] p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold">Aktivitas & Reward Personal</h2>
        {state === "ready" && <span className="text-[10px] text-slate-500">Data akun</span>}
      </div>

      {state === "loading" ? (
        <p role="status" className="text-xs text-slate-400">Memuat aktivitas akun…</p>
      ) : state === "error" ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="alert" className="text-xs text-amber-300">Aktivitas belum dapat dimuat. Data profil tetap tersedia.</p>
          <button type="button" onClick={() => void loadActivity()} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-slate-200 hover:bg-white/5">
            Coba lagi
          </button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {groups.map((group) => {
            const items = data[group.key];
            return (
              <div key={group.key} className="rounded-lg bg-[#0b1220] p-3">
                <div className="flex justify-between text-xs font-bold">
                  <span>{group.label}</span><span>{items.length}</span>
                </div>
                {items.length ? (
                  <ul className="mt-2 space-y-1">
                    {items.slice(0, 4).map((item, index) => (
                      <li key={String(item.id ?? item.user_id ?? index)} className="truncate text-[10px] text-slate-400">
                        {activityLabel(item, group.format)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-[10px] text-slate-600">Belum ada aktivitas.</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
