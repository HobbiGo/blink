"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useGlobalLanguage } from "@/components/GlobalLanguageProvider";

type View = "products" | "following" | "rfqs" | "my-rfqs" | "my-quotes" | "my-products" | "my-orders" | "supplier-orders" | "orders" | "samples";

type SponsoredCampaign = {
  id: string;
  headline: string;
  body: string;
  destination_url: string | null;
  campaign_type: "advertisement" | "product_promotion";
  product_id: string | null;
  company_name: string;
  creative_url: string;
  creative_type: "image" | "video";
  product_name: string | null;
};

type Product = {
  id: string;
  name: string;
  description: string;
  category: string | null;
  price: string | null;
  currency: string;
  moq: number;
  company_name?: string;
  company_id?: string;
  is_following?: boolean;
  status?: string;
  listing_expires_at?: string | null;
  images?: { id: string; url: string }[];
};

type Quotation = {
  id: string;
  supplier_company?: string;
  buyer_company?: string;
  unit_price: string;
  currency: string;
  quantity: number;
  lead_time_days: number | null;
  notes: string;
  status: string;
  rfq_title?: string;
  rfq_status?: string;
  purchase_order_id?: string | null;
};

type PurchaseOrder = {
  id: string;
  status: string;
  currency: string;
  total_amount: string;
  expected_delivery_at: string | null;
  created_at: string;
  buyer_company: string;
  supplier_company: string;
  viewer_side: "buyer" | "supplier";
  item_count: number;
};

type OrderItem = {
  id: string;
  description: string;
  quantity: number;
  unit_price: string;
  currency: string;
  line_total: string;
};

type OrderHistory = {
  id: number;
  from_status: string | null;
  to_status: string;
  note: string;
  created_at: string;
  changed_by_name: string;
};

type SampleRequest = {
  id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  message: string;
  sample_cost: string;
  currency: string;
  status: string;
  supplier_note: string;
  tracking_reference: string | null;
  buyer_company: string;
  supplier_company: string;
  viewer_side: "buyer" | "supplier";
};

type Rfq = {
  id: string;
  title: string;
  requirements: string;
  quantity: number;
  target_currency: string;
  target_price?: string | null;
  deadline?: string | null;
  status?: string;
  buyer_company?: string;
  product_name?: string | null;
  quotations?: Quotation[];
};

const views: { id: View; label: string }[] = [
  { id: "products", label: "Products" },
  { id: "following", label: "Following" },
  { id: "rfqs", label: "Open RFQs" },
  { id: "my-rfqs", label: "My RFQs" },
  { id: "my-quotes", label: "My Quotations" },
  { id: "my-products", label: "My Listings" },
  { id: "my-orders", label: "Buyer Orders" },
  { id: "supplier-orders", label: "Supplier Orders" },
  { id: "orders", label: "All Orders" },
  { id: "samples", label: "Sample Requests" },
];

function dateLabel(value?: string | null) {
  if (!value) return "No expiry set";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
}

export default function MarketPage() {
  const { t } = useGlobalLanguage();
  const [view, setView] = useState<View>("products");
  const [products, setProducts] = useState<Product[]>([]);
  const [sponsoredCampaigns, setSponsoredCampaigns] = useState<SponsoredCampaign[]>([]);
  const [rfqs, setRfqs] = useState<Rfq[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [samples, setSamples] = useState<SampleRequest[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrder | null>(null);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [orderHistory, setOrderHistory] = useState<OrderHistory[]>([]);
  const [sampleFor, setSampleFor] = useState("");
  const [sampleQuantity, setSampleQuantity] = useState("1");
  const [sampleMessage, setSampleMessage] = useState("");
  const [trackingFor, setTrackingFor] = useState("");
  const [trackingReference, setTrackingReference] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [quoteFor, setQuoteFor] = useState("");

  const [productName, setProductName] = useState("");
  const [productDescription, setProductDescription] = useState("");
  const [productCategory, setProductCategory] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [productCurrency, setProductCurrency] = useState("USD");
  const [productMoq, setProductMoq] = useState("1");
  const [productExpiry, setProductExpiry] = useState("");
  const [productMediaFiles, setProductMediaFiles] = useState<File[]>([]);
  const [productMediaPreviews, setProductMediaPreviews] = useState<string[]>([]);

  useEffect(() => {
    return () => productMediaPreviews.forEach((url) => URL.revokeObjectURL(url));
  }, [productMediaPreviews]);

  const [rfqTitle, setRfqTitle] = useState("");
  const [rfqRequirements, setRfqRequirements] = useState("");
  const [rfqQuantity, setRfqQuantity] = useState("1");
  const [rfqCurrency, setRfqCurrency] = useState("USD");
  const [rfqTargetPrice, setRfqTargetPrice] = useState("");
  const [rfqDeadline, setRfqDeadline] = useState("");

  const [quotePrice, setQuotePrice] = useState("");
  const [quoteCurrency, setQuoteCurrency] = useState("USD");
  const [quoteQuantity, setQuoteQuantity] = useState("1");
  const [quoteLeadTime, setQuoteLeadTime] = useState("");
  const [quoteNotes, setQuoteNotes] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const endpoint = view === "my-orders"
        ? "/api/market/orders?view=buyer"
        : view === "supplier-orders"
          ? "/api/market/orders?view=supplier"
          : view === "orders"
            ? "/api/market/orders?view=all"
            : view === "samples"
            ? "/api/market/samples"
            : "/api/market?" + new URLSearchParams({
                view,
                ...((view === "products" || view === "following" || view === "rfqs") ? { q: query } : {}),
              }).toString();
      const response = await fetch(endpoint, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load Market.");

      if (view === "products" || view === "following" || view === "my-products") {
        setProducts(Array.isArray(data.products) ? data.products : []);
        setSponsoredCampaigns(view === "products" && Array.isArray(data.sponsoredCampaigns) ? data.sponsoredCampaigns : []);
      } else if (view === "rfqs" || view === "my-rfqs") {
        setRfqs(Array.isArray(data.rfqs) ? data.rfqs : []);
      } else if (view === "my-orders" || view === "supplier-orders" || view === "orders") {
        setOrders(Array.isArray(data.orders) ? data.orders : []);
      } else if (view === "samples") {
        setSamples(Array.isArray(data.samples) ? data.samples : []);
      } else {
        setQuotations(Array.isArray(data.quotations) ? data.quotations : []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load Market.");
    } finally {
      setLoading(false);
    }
  }, [view, query]);

  useEffect(() => {
    void load();
  }, [load]);

  async function postAction(body: Record<string, unknown>, method: "POST" | "PATCH" = "POST") {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/market", {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The action could not be completed.");
      setMessage("Changes saved successfully.");
      await load();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function orderAction(body: Record<string, unknown>, method: "POST" | "PATCH" = "PATCH") {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/market/orders", {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Purchase order action failed.");
      setMessage("Purchase order updated.");
      await load();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update purchase order.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function sampleAction(body: Record<string, unknown>, method: "POST" | "PATCH" = "PATCH") {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/market/samples", {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Sample request action failed.");
      setMessage("Sample request updated.");
      await load();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update sample request.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function openOrderById(orderId: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/market/orders?orderId=" + encodeURIComponent(orderId), {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load order details.");
      setSelectedOrder(data.order);
      setOrderItems(Array.isArray(data.items) ? data.items : []);
      setOrderHistory(Array.isArray(data.history) ? data.history : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load order details.");
    } finally {
      setBusy(false);
    }
  }

  async function openOrder(order: PurchaseOrder) {
    await openOrderById(order.id);
  }

  async function createSampleRequest(event: FormEvent<HTMLFormElement>, productId: string) {
    event.preventDefault();
    const ok = await sampleAction({ productId, quantity: sampleQuantity, message: sampleMessage }, "POST");
    if (ok) {
      setSampleFor("");
      setSampleQuantity("1");
      setSampleMessage("");
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedView = params.get("view") as View | null;
    const allowedViews: View[] = ["products","following","rfqs","my-rfqs","my-quotes","my-products","my-orders","supplier-orders","orders","samples"];
    if (requestedView && allowedViews.includes(requestedView)) setView(requestedView);
    const orderId = params.get("orderId");
    if (orderId) {
      setBusy(true);
      fetch("/api/market/orders?orderId=" + encodeURIComponent(orderId), {
        credentials:"same-origin",cache:"no-store",
      })
        .then(async (response) => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "Unable to load order details.");
          setSelectedOrder(data.order);
          setOrderItems(Array.isArray(data.items) ? data.items : []);
          setOrderHistory(Array.isArray(data.history) ? data.history : []);
        })
        .catch((err) => setError(err instanceof Error ? err.message : "Unable to load order details."))
        .finally(() => setBusy(false));
    }
  }, []);

  async function uploadProductMedia(file: File) {
    const prepareResponse = await fetch("/api/media/upload", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        category: "product",
      }),
    });
    const prepareData = await prepareResponse.json();
    if (!prepareResponse.ok || !prepareData.success || !prepareData.upload) {
      throw new Error(prepareData.error || "Unable to prepare product image upload.");
    }

    const putResponse = await fetch(prepareData.upload.uploadUrl, {
      method: "PUT",
      headers: prepareData.upload.headers,
      body: file,
    });
    if (!putResponse.ok) throw new Error("A product image could not be uploaded to storage.");

    const completeResponse = await fetch("/api/media/complete", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mediaId: prepareData.upload.mediaId,
        objectKey: prepareData.upload.objectKey,
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        category: "product",
      }),
    });
    const completeData = await completeResponse.json();
    if (!completeResponse.ok || !completeData.success || !completeData.media?.id) {
      throw new Error(completeData.error || "Unable to verify product image upload.");
    }
    return completeData.media.id as string;
  }

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (productMediaFiles.length > 5) {
      setError("Attach no more than five product images.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const mediaIds: string[] = [];
      for (const file of productMediaFiles) mediaIds.push(await uploadProductMedia(file));
      setBusy(false);
      const ok = await postAction({
        action: "createProduct",
        name: productName,
        description: productDescription,
        category: productCategory,
        price: productPrice,
        currency: productCurrency,
        moq: productMoq,
        listingExpiresAt: productExpiry ? new Date(productExpiry).toISOString() : null,
        mediaIds,
      });
      if (ok) {
        setProductName("");
        setProductDescription("");
        setProductCategory("");
        setProductPrice("");
        setProductMoq("1");
        setProductExpiry("");
        setProductMediaFiles([]);
        setProductMediaPreviews([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to upload product images.");
    } finally {
      setBusy(false);
    }
  }

  async function createRfq(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ok = await postAction({
      action: "createRfq",
      title: rfqTitle,
      requirements: rfqRequirements,
      quantity: rfqQuantity,
      currency: rfqCurrency,
      targetPrice: rfqTargetPrice,
      deadline: rfqDeadline ? new Date(rfqDeadline).toISOString() : null,
    });
    if (ok) {
      setRfqTitle("");
      setRfqRequirements("");
      setRfqQuantity("1");
      setRfqTargetPrice("");
      setRfqDeadline("");
    }
  }

  async function submitQuote(event: FormEvent<HTMLFormElement>, rfqId: string) {
    event.preventDefault();
    const ok = await postAction({
      action: "quote",
      rfqId,
      unitPrice: quotePrice,
      currency: quoteCurrency,
      quantity: quoteQuantity,
      leadTimeDays: quoteLeadTime,
      notes: quoteNotes,
    });
    if (ok) {
      setQuoteFor("");
      setQuotePrice("");
      setQuoteQuantity("1");
      setQuoteLeadTime("");
      setQuoteNotes("");
    }
  }

  async function switchView(next: View) {
    setView(next);
    setMessage("");
    setError("");
    setQuoteFor("");
    setSelectedOrder(null);
    setOrderItems([]);
    setOrderHistory([]);
    setSampleFor("");
    setTrackingFor("");
  }

  return (
    <main className="module-page">
      <header className="module-page-header">
        <a href="/dashboard">← Workspace</a>
        <span>GLOBAL B2B COMMERCE</span>
        <h1>Market<span>.</span></h1>
        <p>Discover products, source suppliers, request samples, create purchase orders, and manage supplier quotations.</p>
      </header>

      <section className="module-panel">
        <div className="module-toolbar">
          <div>
            <h2>{t("marketplace")}</h2>
            <p>Explore products, source requests, purchase orders, and sample workflows.</p>
          </div>
          <span className="module-chip">BLINK Market</span>
        </div>
        <div className="module-toolbar" role="tablist" aria-label="Market sections">
          {views.map((item) => (
            <button
              key={item.id}
              type="button"
              className={view === item.id ? "module-chip" : "module-chip"}
              aria-pressed={view === item.id}
              disabled={busy}
              onClick={() => void switchView(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {(view === "products" || view === "following" || view === "rfqs") && (
          <input
            aria-label="Search Market"
            placeholder={view === "rfqs" ? "Search sourcing requests" : "Search products, categories or suppliers"}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        )}

        {!loading && view === "products" && sponsoredCampaigns.length > 0 && (
          <section aria-label="Sponsored Market promotions" className="my-4 space-y-3">
            {sponsoredCampaigns.map((campaign) => (
              <article key={campaign.id} className="module-list-item border border-cyan-400/30 bg-cyan-950/10">
                <div className="min-w-0 flex-1">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <strong>{campaign.company_name}</strong>
                    <span className="module-chip">Sponsored</span>
                    <small>{campaign.campaign_type === "product_promotion" ? "Product promotion" : "Advertisement"}</small>
                  </div>
                  {campaign.creative_type === "video" ? (
                    <video src={campaign.creative_url} controls playsInline preload="metadata" className="mb-3 max-h-72 w-full rounded-xl bg-black object-contain" />
                  ) : (
                    <img src={campaign.creative_url} alt={campaign.headline} loading="lazy" className="mb-3 max-h-72 w-full rounded-xl bg-black object-contain" />
                  )}
                  <h3>{campaign.headline}</h3>
                  {campaign.body && <p>{campaign.body}</p>}
                  {(campaign.destination_url || campaign.product_id) && (
                    <a className="module-chip mt-2 inline-flex" href={campaign.destination_url || "/market"} target={campaign.destination_url ? "_blank" : undefined} rel={campaign.destination_url ? "noopener noreferrer" : undefined}>
                      {campaign.product_name ? "View " + campaign.product_name : "Learn more"} ↗
                    </a>
                  )}
                </div>
              </article>
            ))}
          </section>
        )}
        {loading ? <p>Loading Market…</p> : null}

        {!loading && (view === "products" || view === "following") && (
          products.length === 0 ? <p>{view === "following" ? "You are not following any suppliers yet." : "No products match your search yet."}</p> : products.map((product) => (
            <article className="module-list-item" key={product.id}>
              {product.images?.[0]?.url && (
                <img src={product.images[0].url} alt={product.name} loading="lazy" className="h-28 w-28 rounded-lg object-cover" />
              )}
              <div className="min-w-0">
                {product.images && product.images.length > 1 && (
                  <div className="flex flex-wrap gap-2 mb-2">
                    {product.images.slice(1).map((image) => (
                      <img key={image.id} src={image.url} alt={product.name} loading="lazy" className="h-14 w-14 rounded-md object-cover" />
                    ))}
                  </div>
                )}
                <h3>{product.name}</h3>
                <p>{product.description || "No product details provided."}</p>
                <small>{product.company_name} · {product.category || "General"} · MOQ {product.moq}</small>
                {sampleFor === product.id && (
                  <form onSubmit={(event) => void createSampleRequest(event, product.id)} className="mt-3 space-y-2">
                    <h4>Request product sample</h4>
                    <input aria-label="Sample quantity" type="number" min="1" max="1000" value={sampleQuantity} onChange={(event) => setSampleQuantity(event.target.value)} required />
                    <textarea aria-label="Sample request message" placeholder="Add sample requirements or delivery notes" value={sampleMessage} onChange={(event) => setSampleMessage(event.target.value)} maxLength={2000} />
                    <div className="module-toolbar">
                      <button disabled={busy}>Send sample request</button>
                      <button type="button" className="module-chip" onClick={() => setSampleFor("")}>Cancel</button>
                    </div>
                  </form>
                )}
              </div>
              <div className="flex flex-col items-end gap-2">
                <strong>{product.price !== null ? product.currency + " " + product.price : "Contact supplier"}</strong>
                <button type="button" className="module-chip" disabled={busy || !product.company_id} onClick={async () => { if (!product.company_id) return; setBusy(true); setError(""); try { const response = await fetch("/api/market/follow", { method: product.is_following ? "DELETE" : "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: product.company_id }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Unable to update supplier follow."); setProducts((current) => current.map((item) => item.company_id === product.company_id ? { ...item, is_following: !product.is_following } : item)); } catch (err) { setError(err instanceof Error ? err.message : "Unable to update supplier follow."); } finally { setBusy(false); } }}>{product.is_following ? "Following supplier" : "Follow supplier"}</button>
                <button type="button" className="module-chip" disabled={busy} onClick={() => setSampleFor(sampleFor === product.id ? "" : product.id)}>Request sample</button>
              </div>
            </article>
          ))
        )}

        {!loading && view === "rfqs" && (
          rfqs.length === 0 ? <p>No open RFQs are available right now.</p> : rfqs.map((rfq) => (
            <article className="module-list-item" key={rfq.id}>
              <div>
                <h3>{rfq.title}</h3>
                <p>{rfq.requirements || "Buyer has not added extra requirements."}</p>
                <small>{rfq.buyer_company} · Quantity {rfq.quantity} · {rfq.target_currency} {rfq.target_price || "Target price open"}</small>
                {rfq.deadline && <small>Deadline: {dateLabel(rfq.deadline)}</small>}
                {quoteFor === rfq.id ? (
                  <form onSubmit={(event) => void submitQuote(event, rfq.id)}>
                    <h4>Submit supplier quotation</h4>
                    <div className="module-inline-fields">
                      <input aria-label="Unit price" type="number" min="0" step="0.01" placeholder="Unit price" value={quotePrice} onChange={(event) => setQuotePrice(event.target.value)} required />
                      <select aria-label="Quotation currency" value={quoteCurrency} onChange={(event) => setQuoteCurrency(event.target.value)}>
                        <option>USD</option><option>IDR</option><option>EUR</option><option>SGD</option>
                      </select>
                    </div>
                    <div className="module-inline-fields">
                      <input aria-label="Quantity offered" type="number" min="1" placeholder="Quantity" value={quoteQuantity} onChange={(event) => setQuoteQuantity(event.target.value)} required />
                      <input aria-label="Lead time days" type="number" min="0" placeholder="Lead time (days)" value={quoteLeadTime} onChange={(event) => setQuoteLeadTime(event.target.value)} />
                    </div>
                    <textarea aria-label="Quotation notes" placeholder="Add terms, delivery or product notes" value={quoteNotes} onChange={(event) => setQuoteNotes(event.target.value)} maxLength={2000} />
                    <div className="module-toolbar">
                      <button disabled={busy}>Send quotation</button>
                      <button type="button" className="module-chip" onClick={() => setQuoteFor("")}>Cancel</button>
                    </div>
                  </form>
                ) : (
                  <button type="button" disabled={busy} onClick={() => setQuoteFor(rfq.id)}>Respond with quotation</button>
                )}
              </div>
            </article>
          ))
        )}

        {!loading && view === "my-rfqs" && (
          rfqs.length === 0 ? <p>Your company has not created any RFQs yet.</p> : rfqs.map((rfq) => (
            <article className="module-list-item" key={rfq.id}>
              <div>
                <h3>{rfq.title}</h3>
                <p>{rfq.requirements || "No extra requirements."}</p>
                <small>Quantity {rfq.quantity} · Status: {rfq.status} · {rfq.quotations?.length || 0} quotations</small>
                {(rfq.quotations || []).map((quote) => (
                  <div className="module-list-item" key={quote.id}>
                    <div>
                      <strong>{quote.supplier_company || "Supplier"}</strong>
                      <p>{quote.currency} {quote.unit_price} · Quantity {quote.quantity} · {quote.lead_time_days ?? "—"} days</p>
                      <small>{quote.notes} · Status: {quote.status}</small>
                    </div>
                    {rfq.status === "open" && quote.status === "submitted" && (
                      <div className="module-toolbar">
                        <button disabled={busy} onClick={() => void postAction({ action: "respondQuote", quoteId: quote.id, decision: "accept" }, "PATCH")}>Accept</button>
                        <button className="module-chip" disabled={busy} onClick={() => void postAction({ action: "respondQuote", quoteId: quote.id, decision: "reject" }, "PATCH")}>Reject</button>
                      </div>
                    )}
                    {rfq.status === "closed" && quote.status === "accepted" && !quote.purchase_order_id && (
                      <button type="button" disabled={busy} onClick={() => void orderAction({ quotationId: quote.id }, "POST")}>Create purchase order</button>
                    )}
                    {rfq.status === "closed" && quote.status === "accepted" && quote.purchase_order_id && (
                      <button type="button" className="module-chip" disabled={busy} onClick={() => { setView("orders"); void openOrderById(quote.purchase_order_id as string); }}>Open purchase order</button>
                    )}
                  </div>
                ))}
                {rfq.status === "open" && (
                  <button className="module-chip" disabled={busy} onClick={() => void postAction({ action: "closeRfq", rfqId: rfq.id }, "PATCH")}>Close RFQ</button>
                )}
              </div>
            </article>
          ))
        )}

        {!loading && view === "my-quotes" && (
          quotations.length === 0 ? <p>Your company has not submitted quotations yet.</p> : quotations.map((quote) => (
            <article className="module-list-item" key={quote.id}>
              <div>
                <h3>{quote.rfq_title}</h3>
                <p>{quote.buyer_company} · {quote.currency} {quote.unit_price} · Quantity {quote.quantity}</p>
                <small>RFQ: {quote.rfq_status} · Quotation: {quote.status}</small>
                {quote.notes && <p>{quote.notes}</p>}
              </div>
              {quote.status === "submitted" && quote.rfq_status === "open" && (
                <button className="module-chip" disabled={busy} onClick={() => void postAction({ action: "withdrawQuote", quoteId: quote.id }, "PATCH")}>Withdraw</button>
              )}
            </article>
          ))
        )}

        {!loading && (view === "my-orders" || view === "supplier-orders" || view === "orders") && (
          <>
            {orders.length === 0 ? <p>No purchase orders yet.</p> : orders.map((order) => (
              <article className="module-list-item" key={order.id}>
                <div className="min-w-0">
                  <h3>Order {order.id.slice(0,8).toUpperCase()}</h3>
                  <p>{order.viewer_side === "buyer" ? "Supplier: " + order.supplier_company : "Buyer: " + order.buyer_company}</p>
                  <small>{order.currency} {order.total_amount} · {order.item_count} item(s) · {order.status.replaceAll("_"," ")}</small>
                  <small>Expected delivery: {dateLabel(order.expected_delivery_at)}</small>
                  <small>Created: {dateLabel(order.created_at)}</small>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <button type="button" className="module-chip" disabled={busy} onClick={() => void openOrder(order)}>Details</button>
                  {order.viewer_side === "supplier" && order.status === "pending_supplier_confirmation" && (
                    <div className="module-toolbar">
                      <button disabled={busy} onClick={() => void orderAction({action:"respond",orderId:order.id,decision:"accept"})}>Accept</button>
                      <button className="module-chip" disabled={busy} onClick={() => void orderAction({action:"respond",orderId:order.id,decision:"reject"})}>Reject</button>
                    </div>
                  )}
                  {order.viewer_side === "buyer" && order.status === "pending_supplier_confirmation" && (
                    <button className="module-chip" disabled={busy} onClick={() => void orderAction({action:"cancel",orderId:order.id})}>Cancel order</button>
                  )}
                  {order.viewer_side === "supplier" && order.status === "confirmed" && (
                    <button disabled={busy} onClick={() => void orderAction({action:"advance",orderId:order.id,nextStatus:"in_fulfillment"})}>Start fulfillment</button>
                  )}
                  {order.viewer_side === "buyer" && order.status === "delivered" && (
                    <button disabled={busy} onClick={() => void orderAction({action:"advance",orderId:order.id,nextStatus:"completed"})}>Confirm completion</button>
                  )}
                </div>
              </article>
            ))}
            {selectedOrder && (
              <section className="module-panel">
                <div className="module-toolbar">
                  <div>
                    <h3>Order details · {selectedOrder.id.slice(0,8).toUpperCase()}</h3>
                    <p>{selectedOrder.buyer_company} → {selectedOrder.supplier_company}</p>
                  </div>
                  <div className="module-toolbar">
                    <button type="button" disabled={busy} onClick={async () => {
                      setBusy(true);
                      setError("");
                      try {
                        const response = await fetch("/api/chat", {
                          method: "POST",
                          credentials: "same-origin",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "createOrderConversation", orderId: selectedOrder.id }),
                        });
                        const data = await response.json();
                        if (!response.ok || !data.conversationId) throw new Error(data.error || "Unable to open order conversation.");
                        window.location.href = "/chat?conversationId=" + encodeURIComponent(data.conversationId);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Unable to open order conversation.");
                        setBusy(false);
                      }
                    }}>Chat with buyer / supplier</button>
                    <button type="button" className="module-chip" onClick={() => setSelectedOrder(null)}>Close</button>
                  </div>
                </div>
                <p className="text-sm">Status: {selectedOrder.status.replaceAll("_"," ")} · Total: {selectedOrder.currency} {selectedOrder.total_amount}</p>
                <div className="module-toolbar">
                  <a className="module-chip" href="/logistics">Open Logistics</a>
                  <a className="module-chip" href="/finance">Open Finance</a>
                </div>
                {orderItems.map((item) => (
                  <article className="module-list-item" key={item.id}>
                    <div><strong>{item.description}</strong><small>Quantity {item.quantity} · {item.currency} {item.unit_price} each</small></div>
                    <strong>{item.currency} {item.line_total}</strong>
                  </article>
                ))}
                <h4>Status history</h4>
                {orderHistory.map((entry) => (
                  <article className="module-list-item" key={entry.id}>
                    <div><strong>{entry.to_status.replaceAll("_"," ")}</strong><small>{entry.changed_by_name} · {dateLabel(entry.created_at)}</small><p>{entry.note}</p></div>
                  </article>
                ))}
              </section>
            )}
          </>
        )}

        {!loading && view === "samples" && (
          samples.length === 0 ? <p>No sample requests yet.</p> : samples.map((sample) => (
            <article className="module-list-item" key={sample.id}>
              <div className="min-w-0">
                <h3>{sample.product_name}</h3>
                <p>{sample.viewer_side === "buyer" ? "Supplier: " + sample.supplier_company : "Buyer: " + sample.buyer_company}</p>
                <small>Quantity {sample.quantity} · {sample.currency} {sample.sample_cost} · {sample.status}</small>
                {sample.message && <small>Request: {sample.message}</small>}
                {sample.supplier_note && <small>Supplier note: {sample.supplier_note}</small>}
                {sample.tracking_reference && <small>Tracking reference (supplier-provided): {sample.tracking_reference}</small>}
                {trackingFor === sample.id && (
                  <form onSubmit={(event) => {
                    event.preventDefault();
                    void sampleAction({action:"ship",sampleId:sample.id,trackingReference});
                    setTrackingFor("");
                    setTrackingReference("");
                  }} className="mt-2 flex flex-wrap gap-2">
                    <input aria-label="Tracking reference" placeholder="Tracking reference" value={trackingReference} onChange={(event) => setTrackingReference(event.target.value)} maxLength={160} required />
                    <button disabled={busy}>Mark shipped</button>
                  </form>
                )}
              </div>
              <div className="flex flex-col items-end gap-2">
                {sample.viewer_side === "supplier" && sample.status === "pending" && (
                  <div className="module-toolbar">
                    <button disabled={busy} onClick={() => void sampleAction({action:"approve",sampleId:sample.id})}>Approve</button>
                    <button className="module-chip" disabled={busy} onClick={() => void sampleAction({action:"reject",sampleId:sample.id})}>Reject</button>
                  </div>
                )}
                {sample.viewer_side === "supplier" && sample.status === "approved" && (
                  <button className="module-chip" disabled={busy} onClick={() => setTrackingFor(trackingFor === sample.id ? "" : sample.id)}>Record dispatch</button>
                )}
                {sample.viewer_side === "buyer" && sample.status === "shipped" && (
                  <button disabled={busy} onClick={() => void sampleAction({action:"receive",sampleId:sample.id})}>Confirm received</button>
                )}
                {sample.viewer_side === "buyer" && ["pending","approved"].includes(sample.status) && (
                  <button className="module-chip" disabled={busy} onClick={() => void sampleAction({action:"cancel",sampleId:sample.id})}>Cancel request</button>
                )}
              </div>
            </article>
          ))
        )}

        {!loading && view === "my-products" && (
          products.length === 0 ? <p>Your company has no product listings yet.</p> : products.map((product) => (
            <article className="module-list-item" key={product.id}>
              {product.images?.[0]?.url && (
                <img src={product.images[0].url} alt={product.name} loading="lazy" className="h-24 w-24 rounded-lg object-cover" />
              )}
              <div>
                {product.images && product.images.length > 1 && (
                  <div className="flex flex-wrap gap-2 mb-2">
                    {product.images.slice(1).map((image) => (
                      <img key={image.id} src={image.url} alt={product.name} loading="lazy" className="h-12 w-12 rounded-md object-cover" />
                    ))}
                  </div>
                )}
                <h3>{product.name}</h3>
                <p>{product.description || "No product details."}</p>
                <small>Status: {product.status} · Listing expiry: {dateLabel(product.listing_expires_at)}</small>
              </div>
              {product.status !== "published" && (
                <button disabled={busy} onClick={() => void postAction({ action: "renewListing", productId: product.id, days: 30 }, "PATCH")}>Renew 30 days</button>
              )}
            </article>
          ))
        )}
      </section>

      <section className="module-panel">
        <h2>List a product</h2>
        <p>Product listing lifetime is separate from paid promotion duration.</p>
        <form onSubmit={(event) => void createProduct(event)}>
          <input aria-label="Product name" placeholder="Product name" value={productName} onChange={(event) => setProductName(event.target.value)} maxLength={180} required />
          <textarea aria-label="Product details" placeholder="Product details and specifications" value={productDescription} onChange={(event) => setProductDescription(event.target.value)} maxLength={4000} />
          <label htmlFor="product-images">Product images (up to 5, JPG/PNG/WebP/GIF, max 10 MB each)</label>
          <input
            id="product-images"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            disabled={busy}
            onChange={(event) => {
              const selected = Array.from(event.target.files || []);
              if (selected.length > 5) {
                setError("Choose up to five product images.");
                event.currentTarget.value = "";
                return;
              }
              const invalid = selected.find((file) =>
                !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type) ||
                file.size <= 0 || file.size > 10 * 1024 * 1024
              );
              if (invalid) {
                setError("Each image must be JPG, PNG, WebP or GIF and no larger than 10 MB.");
                event.currentTarget.value = "";
                return;
              }
              setError("");
              setProductMediaFiles(selected);
              setProductMediaPreviews(selected.map((file) => URL.createObjectURL(file)));
            }}
          />
          {productMediaPreviews.length > 0 && (
            <div className="flex flex-wrap gap-2" aria-label="Product image previews">
              {productMediaPreviews.map((preview, index) => (
                <img key={preview} src={preview} alt={`Product image preview ${index + 1}`} className="h-20 w-20 rounded-lg object-cover" />
              ))}
            </div>
          )}
          <input aria-label="Product category" placeholder="Category" value={productCategory} onChange={(event) => setProductCategory(event.target.value)} maxLength={100} />
          <div className="module-inline-fields">
            <input aria-label="Price" type="number" min="0" step="0.01" placeholder="Price" value={productPrice} onChange={(event) => setProductPrice(event.target.value)} />
            <select aria-label="Product currency" value={productCurrency} onChange={(event) => setProductCurrency(event.target.value)}>
              <option>USD</option><option>IDR</option><option>EUR</option><option>SGD</option>
            </select>
            <input aria-label="Minimum order quantity" type="number" min="1" placeholder="MOQ" value={productMoq} onChange={(event) => setProductMoq(event.target.value)} required />
          </div>
          <label htmlFor="listing-expiry">Optional listing expiry date and time</label>
          <input id="listing-expiry" type="datetime-local" value={productExpiry} onChange={(event) => setProductExpiry(event.target.value)} />
          <button disabled={busy}>Publish product</button>
        </form>
      </section>

      <section className="module-panel">
        <h2>Create buyer RFQ</h2>
        <p>Invite suppliers to respond with price, quantity and lead-time quotations.</p>
        <form onSubmit={(event) => void createRfq(event)}>
          <input aria-label="RFQ title" placeholder="What do you need to source?" value={rfqTitle} onChange={(event) => setRfqTitle(event.target.value)} maxLength={180} required />
          <textarea aria-label="RFQ requirements" placeholder="Describe specifications, quality, delivery and other requirements" value={rfqRequirements} onChange={(event) => setRfqRequirements(event.target.value)} maxLength={4000} />
          <div className="module-inline-fields">
            <input aria-label="RFQ quantity" type="number" min="1" placeholder="Quantity" value={rfqQuantity} onChange={(event) => setRfqQuantity(event.target.value)} required />
            <select aria-label="RFQ currency" value={rfqCurrency} onChange={(event) => setRfqCurrency(event.target.value)}>
              <option>USD</option><option>IDR</option><option>EUR</option><option>SGD</option>
            </select>
            <input aria-label="Target price" type="number" min="0" step="0.01" placeholder="Target unit price (optional)" value={rfqTargetPrice} onChange={(event) => setRfqTargetPrice(event.target.value)} />
          </div>
          <label htmlFor="rfq-deadline">Optional response deadline</label>
          <input id="rfq-deadline" type="datetime-local" value={rfqDeadline} onChange={(event) => setRfqDeadline(event.target.value)} />
          <button disabled={busy}>Publish RFQ</button>
        </form>
      </section>

      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </main>
  );
}
