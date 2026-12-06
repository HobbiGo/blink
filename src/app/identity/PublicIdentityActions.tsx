"use client";

import { useState } from "react";

export default function PublicIdentityActions({ publicId, type }: { publicId: string; type: "personal" | "company" }) {
  const [busy, setBusy] = useState(false);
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

  return (
    <div className="mt-5">
      <button type="button" onClick={submit} disabled={busy} className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50">
        {busy ? "Sending…" : type === "personal" ? "Connect" : "Request Company Connection"}
      </button>
      {message && <p role="status" className="mt-3 text-sm text-emerald-300">{message}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-amber-300">{error}</p>}
    </div>
  );
}
