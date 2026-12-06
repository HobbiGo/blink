"use client";

import { useState } from "react";

export default function PublicIdentityActions({ publicId, type }: { publicId: string; type: "personal" | "company" }) {
  const [busy, setBusy] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true); setMessage(""); setError("");
    try {
      const response = await fetch(type === "personal" ? "/api/public-connect" : "/api/company-connections", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(type === "personal" ? { publicId } : { companyPublicId: publicId }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Unable to send request.");
      setMessage(data.message || "Request sent.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send request.");
    } finally {
      setBusy(false);
    }
  }

  async function followCompany() {
    if (type !== "company") return;
    setFollowBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/follow", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType: "company", publicId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to follow company.");
      setMessage("You are following this company.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to follow company."); }
    finally { setFollowBusy(false); }
  }

  return (
    <div className="mt-5">
      <button type="button" onClick={submit} disabled={busy} className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50">
        {busy ? "Sending…" : type === "personal" ? "Connect" : "Request Company Connection"}
      </button>
      {type === "company" && <button type="button" onClick={followCompany} disabled={followBusy} className="ml-2 rounded-xl border border-cyan-400/30 px-5 py-3 text-sm font-semibold text-cyan-200 disabled:opacity-50">{followBusy ? "Please wait…" : "Follow Company"}</button>}
      {message && <p role="status" className="mt-3 text-sm text-emerald-300">{message}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-amber-300">{error}</p>}
    </div>
  );
}
