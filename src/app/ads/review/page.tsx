"use client";

import { useCallback, useEffect, useState } from "react";

type Campaign = {
  id: string;
  name: string;
  headline: string;
  body: string;
  placement: string;
  campaign_type: string;
  budget_amount: string;
  currency: string;
  duration_days: number;
  starts_at: string;
  ends_at: string;
  company_name: string;
  creative_url: string;
  creative_type: "image" | "video";
  product_name: string | null;
  review_status: string;
  billing_status: string;
};

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
}

export default function AdsReviewPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/ads/review", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load review queue.");
      setCampaigns(Array.isArray(data.campaigns) ? data.campaigns : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load review queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function decide(campaignId: string, decision: "approve" | "reject") {
    const note = (notes[campaignId] || "").trim();
    if (decision === "reject" && note.length < 8) {
      setError("A rejection reason of at least 8 characters is required.");
      return;
    }
    setBusyId(campaignId);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/ads/review", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, decision, note }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to record review.");
      setNotice(decision === "approve" ? "Campaign approved. Payment must still be verified before delivery." : "Campaign rejected.");
      setNotes((current) => ({ ...current, [campaignId]: "" }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to record review.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <main className="module-page">
      <header className="module-page-header">
        <a href="/ads">← Ads manager</a>
        <span>TRUST & SAFETY</span>
        <h1>Campaign review<span>.</span></h1>
        <p>Restricted reviewer workspace. Approval does not mean payment has been received.</p>
      </header>

      <section className="module-panel">
        <div className="module-toolbar">
          <div><h2>Pending campaigns</h2><p>Review the creative and destination before approving delivery eligibility.</p></div>
          <button type="button" className="module-chip" onClick={() => void load()} disabled={loading || !!busyId}>Refresh</button>
        </div>
        {loading ? <p>Loading review queue…</p> : campaigns.length === 0 ? <p>No campaigns are waiting for review.</p> : campaigns.map((campaign) => (
          <article key={campaign.id} className="module-list-item">
            <div className="grid w-full gap-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><h3>{campaign.name}</h3><p>{campaign.company_name} · {campaign.campaign_type.replaceAll("_", " ")}</p></div>
                <span className="module-chip">{campaign.currency} {campaign.budget_amount}</span>
              </div>
              {campaign.creative_type === "video" ? (
                <video src={campaign.creative_url} controls playsInline preload="metadata" className="max-h-72 w-full rounded-xl bg-black object-contain" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={campaign.creative_url} alt="Campaign creative for review" className="max-h-72 w-full rounded-xl bg-black object-contain" />
              )}
              <h4 className="font-semibold">{campaign.headline}</h4>
              {campaign.body && <p className="whitespace-pre-wrap text-sm text-slate-300">{campaign.body}</p>}
              <small>{campaign.placement} · {campaign.duration_days} days · {dateLabel(campaign.starts_at)} → {dateLabel(campaign.ends_at)}</small>
              {campaign.product_name && <small>Promoted listing: {campaign.product_name}</small>}
              <textarea aria-label={"Review note for " + campaign.name} rows={2} maxLength={1000} placeholder="Optional approval note, or required rejection reason (8+ characters)" value={notes[campaign.id] || ""} onChange={(event) => setNotes((current) => ({ ...current, [campaign.id]: event.target.value }))} />
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!!busyId} onClick={() => void decide(campaign.id, "approve")}>Approve campaign</button>
                <button type="button" className="module-chip" disabled={!!busyId || (notes[campaign.id] || "").trim().length < 8} onClick={() => void decide(campaign.id, "reject")}>Reject</button>
              </div>
              <p className="text-xs text-amber-200/80">Review: {campaign.review_status} · Billing: {campaign.billing_status}. Campaign remains undisplayed until it is approved and a signed payment webhook confirms the exact amount and currency.</p>
            </div>
          </article>
        ))}
      </section>
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
    </main>
  );
}
