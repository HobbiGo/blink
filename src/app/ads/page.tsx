"use client";

import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useGlobalLanguage } from "@/components/GlobalLanguageProvider";

type Product = {
  id: string;
  name: string;
  listing_expires_at: string | null;
};

type Campaign = {
  id: string;
  campaign_type: "advertisement" | "product_promotion";
  product_name: string | null;
  name: string;
  headline: string;
  placement: string;
  duration_days: number;
  starts_at: string;
  ends_at: string;
  budget_amount: string;
  currency: string;
  status: string;
  review_status: string;
  billing_status: string;
  creative_url: string;
  creative_type: "image" | "video";
};

function localDateTimeValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0,16);
}

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
}

export default function AdsPage() {
  const { t } = useGlobalLanguage();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [campaignType, setCampaignType] = useState<"advertisement" | "product_promotion">("advertisement");
  const [productId, setProductId] = useState("");
  const [name, setName] = useState("");
  const [headline, setHeadline] = useState("");
  const [body, setBody] = useState("");
  const [placement, setPlacement] = useState("feed");
  const [durationDays, setDurationDays] = useState("7");
  const [startsAt, setStartsAt] = useState(() => localDateTimeValue(new Date(Date.now() + 10 * 60000)));
  const [budgetAmount, setBudgetAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [destinationUrl, setDestinationUrl] = useState("");
  const [creativeFile, setCreativeFile] = useState<File | null>(null);
  const [creativeMediaId, setCreativeMediaId] = useState("");
  const [creativeUrl, setCreativeUrl] = useState("");
  const [creativeType, setCreativeType] = useState<"image" | "video" | "">("");
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const calculatedEnd = useMemo(() => {
    if (!startsAt) return "";
    const start = new Date(startsAt);
    const days = Number(durationDays);
    if (Number.isNaN(start.getTime()) || !Number.isInteger(days)) return "";
    return new Date(start.getTime() + days * 24 * 60 * 60 * 1000).toLocaleString();
  }, [startsAt,durationDays]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [campaignResponse, productResponse] = await Promise.all([
        fetch("/api/ads", { credentials:"same-origin",cache:"no-store" }),
        fetch("/api/ads?view=products", { credentials:"same-origin",cache:"no-store" }),
      ]);
      const [campaignData,productData] = await Promise.all([campaignResponse.json(),productResponse.json()]);
      if (!campaignResponse.ok) throw new Error(campaignData.error || "Unable to load campaigns.");
      if (!productResponse.ok) throw new Error(productData.error || "Unable to load products.");
      setCampaigns(Array.isArray(campaignData.campaigns) ? campaignData.campaigns : []);
      setProducts(Array.isArray(productData.products) ? productData.products : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load Ads.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function uploadCreative(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] || null;
    setCreativeFile(file);
    setCreativeMediaId("");
    setCreativeUrl("");
    setCreativeType("");
    setError("");
    if (!file) return;

    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");
    if (!isImage && !isVideo) {
      setError("Choose an image or video creative.");
      setCreativeFile(null);
      return;
    }
    if ((isImage && file.size > 10 * 1024 * 1024) || (isVideo && file.size > 100 * 1024 * 1024)) {
      setError(isImage ? "Images must be 10 MB or smaller." : "Videos must be 100 MB or smaller.");
      setCreativeFile(null);
      return;
    }

    setUploading(true);
    try {
      const prepare = await fetch("/api/media/upload", {
        method:"POST",
        credentials:"same-origin",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({fileName:file.name,mimeType:file.type,sizeBytes:file.size,category:"ad"}),
      });
      const prepared = await prepare.json();
      if (!prepare.ok) throw new Error(prepared.error || "Unable to prepare creative upload.");

      const upload = await fetch(prepared.upload.uploadUrl, {
        method:"PUT",
        headers:prepared.upload.headers,
        body:file,
      });
      if (!upload.ok) throw new Error("Creative upload to media storage failed.");

      const complete = await fetch("/api/media/complete", {
        method:"POST",
        credentials:"same-origin",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          mediaId:prepared.upload.mediaId,
          objectKey:prepared.upload.objectKey,
          fileName:file.name,
          mimeType:file.type,
          sizeBytes:file.size,
          category:"ad",
        }),
      });
      const completed = await complete.json();
      if (!complete.ok) throw new Error(completed.error || "Unable to verify uploaded creative.");

      setCreativeMediaId(completed.media.id);
      setCreativeUrl(completed.media.public_url);
      setCreativeType(completed.media.media_type);
      setNotice("Creative uploaded and verified.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Creative upload failed.");
      setCreativeFile(null);
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  async function createCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/ads", {
        method:"POST",
        credentials:"same-origin",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          action:"createCampaign",
          campaignType,
          productId:campaignType==="product_promotion" ? productId : null,
          name,headline,body,placement,
          creativeMediaId,
          durationDays:Number(durationDays),
          startsAt:new Date(startsAt).toISOString(),
          budgetAmount,
          currency,
          destinationUrl,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save campaign.");
      setNotice(data.notice || "Campaign draft saved.");
      setName("");
      setHeadline("");
      setBody("");
      setProductId("");
      setBudgetAmount("");
      setDestinationUrl("");
      setCreativeFile(null);
      setCreativeMediaId("");
      setCreativeUrl("");
      setCreativeType("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save campaign.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelCampaign(campaignId: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/ads", {
        method:"PATCH",
        credentials:"same-origin",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"cancelCampaign",campaignId}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to cancel campaign.");
      setNotice("Campaign cancelled.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to cancel campaign.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="module-page">
      <header className="module-page-header">
        <a href="/dashboard">← Workspace</a>
        <span>GROWTH & PROMOTION</span>
        <h1>BLIN9 {t("ads")}<span>.</span></h1>
        <p>Create scheduled advertising campaigns and product promotions with fixed duration options.</p>
      </header>

      <section className="module-panel">
        <div className="module-toolbar">
          <div>
            <h2>Campaign manager</h2>
            <p>Advertising and product promotion are scheduled separately from product listing lifetime.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="module-chip">{campaigns.length} campaigns</span>
            <a href="/ads/review" className="module-chip">Reviewer workspace</a>
          </div>
        </div>
        <p className="text-sm leading-6 text-amber-200/80">Campaigns require both an authorized Ads review approval and verified payment before delivery. Preview manual bank transfers are reviewed by the authorized Finance reviewer; automated provider webhooks remain disabled in manual mode.</p>
      </section>

      <section className="module-panel">
        <h2>Create campaign</h2>
        <form onSubmit={(event) => void createCampaign(event)} className="space-y-3">
          <div className="module-inline-fields">
            <select aria-label="Campaign type" value={campaignType} onChange={(event) => setCampaignType(event.target.value as "advertisement" | "product_promotion")}>
              <option value="advertisement">Advertisement campaign</option>
              <option value="product_promotion">Product promotion</option>
            </select>
            <select aria-label="Campaign placement" value={placement} onChange={(event) => setPlacement(event.target.value)}>
              <option value="feed">Feed placement</option>
              <option value="marketplace">Market placement</option>
              <option value="sidebar">Sidebar placement</option>
            </select>
          </div>
          {campaignType === "product_promotion" && (
            <select aria-label="Product to promote" value={productId} onChange={(event) => setProductId(event.target.value)} required>
              <option value="">Select one of your active product listings</option>
              {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
            </select>
          )}
          <input aria-label="Campaign name" placeholder="Internal campaign name" value={name} onChange={(event) => setName(event.target.value)} maxLength={160} minLength={3} required />
          <input aria-label="Creative headline" placeholder="Creative headline" value={headline} onChange={(event) => setHeadline(event.target.value)} maxLength={180} minLength={3} required />
          <textarea aria-label="Campaign message" placeholder="Campaign message or product promotion details" value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} rows={3} />
          <label htmlFor="ad-creative">Creative image or video</label>
          <input id="ad-creative" type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm" onChange={(event) => void uploadCreative(event)} />
          {uploading && <p className="text-xs text-blue-300">Uploading and verifying creative…</p>}
          {creativeMediaId && (
            <div className="module-list-item">
              <div>
                <strong>{creativeFile?.name || "Creative uploaded"}</strong>
                <small>{creativeType} · Verified in BLINK media storage</small>
              </div>
              <span className="module-chip">Ready</span>
            </div>
          )}
          {creativeUrl && creativeType === "image" && <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={creativeUrl} alt="Uploaded campaign creative preview" className="max-h-48 rounded-xl object-contain" />
          </>}
          <input aria-label="Destination URL" type="url" placeholder="Destination URL (optional)" value={destinationUrl} onChange={(event) => setDestinationUrl(event.target.value)} maxLength={1000} />
          <div className="module-inline-fields">
            <select aria-label="Campaign duration" value={durationDays} onChange={(event) => setDurationDays(event.target.value)}>
              <option value="1">1 day</option>
              <option value="3">3 days</option>
              <option value="7">7 days</option>
              <option value="14">14 days</option>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
            </select>
            <input aria-label="Campaign start date and time" type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required />
          </div>
          <div className="module-list-item">
            <div>
              <strong>Scheduled end</strong>
              <small>{calculatedEnd || "Choose a valid start date and duration."}</small>
            </div>
            <span className="module-chip">{durationDays} days</span>
          </div>
          <div className="module-inline-fields">
            <input aria-label="Campaign budget" type="number" min="0.01" step="0.01" placeholder="Campaign budget" required value={budgetAmount} onChange={(event) => setBudgetAmount(event.target.value)} />
            <select aria-label="Campaign currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
              <option>USD</option><option>IDR</option><option>EUR</option><option>SGD</option>
            </select>
          </div>
          <button type="submit" disabled={busy || uploading || !creativeMediaId || (campaignType === "product_promotion" && !productId)}>
            {busy ? "Saving…" : "Save campaign draft"}
          </button>
        </form>
      </section>

      <section className="module-panel">
        <div className="module-toolbar">
          <h2>Your campaigns</h2>
          <span className="module-chip">{campaigns.length}</span>
        </div>
        {loading ? <p>Loading campaigns…</p> : campaigns.length === 0 ? (
          <p>No campaigns yet. Create a draft to begin.</p>
        ) : campaigns.map((campaign) => (
          <article className="module-list-item" key={campaign.id}>
            <div className="flex min-w-0 gap-3">
              {campaign.creative_type === "image" && campaign.creative_url && <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={campaign.creative_url} alt="" className="h-16 w-16 rounded-lg object-cover" />
              </>}
              <div className="min-w-0">
                <h3>{campaign.name}</h3>
                <p>{campaign.headline}</p>
                <small>{campaign.campaign_type === "product_promotion" ? `Product: ${campaign.product_name || "Listing"}` : "Advertisement"} · {campaign.placement} · {campaign.duration_days} days</small>
                <small>{dateLabel(campaign.starts_at)} → {dateLabel(campaign.ends_at)}</small>
                <small>Review: {campaign.review_status} · Billing: {campaign.billing_status} · Status: {campaign.status}</small>
                {campaign.billing_status !== "paid" && (
                  <>
                    <small className="break-all text-amber-200/80">Payment reference: {campaign.id} · Exact amount: {campaign.currency} {campaign.budget_amount}</small>
                    <a href="/finance/manual-payments" className="text-xs text-blue-300 underline">Submit manual campaign payment →</a>
                  </>
                )}
              </div>
            </div>
            {["draft","scheduled","paused","active"].includes(campaign.status) && (
              <button type="button" className="module-chip" disabled={busy} onClick={() => void cancelCampaign(campaign.id)}>Cancel</button>
            )}
          </article>
        ))}
      </section>

      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
    </main>
  );
}
