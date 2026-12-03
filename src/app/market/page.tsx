"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

type View = "products" | "rfqs" | "my-rfqs" | "my-quotes" | "my-products" | "my-orders" | "supplier-orders" | "samples";

type Product = {
  id: string;
  name: string;
  description: string;
  category: string | null;
  price: string | null;
  currency: string;
  moq: number;
  company_name?: string;
  status?: string;
  listing_expires_at?: string | null;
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
  { id: "rfqs", label: "Open RFQs" },
  { id: "my-rfqs", label: "My RFQs" },
  { id: "my-quotes", label: "My Quotations" },
  { id: "my-products", label: "My Listings" },
  { id: "my-orders", label: "Buyer Orders" },
  { id: "supplier-orders", label: "Supplier Orders" },
  { id: "samples", label: "Sample Requests" },
];

function dateLabel(value?: string | null) {
  if (!value) return "No expiry set";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
}

export default function MarketPage() {
  const [view, setView] = useState<View>("products");
  const [products, setProducts] = useState<Product[]>([]);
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
          : view === "samples"
            ? "/api/market/samples"
            : "/api/market?" + new URLSearchParams({
                view,
                ...((view === "products" || view === "rfqs") ? { q: query } : {}),
              }).toString();
      const response = await fetch(endpoint, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load Market.");

      if (view === "products" || view === "my-products") {
        setProducts(Array.isArray(data.products) ? data.products : []);
      } else if (view === "rfqs" || view === "my-rfqs") {
        setRfqs(Array.isArray(data.rfqs) ? data.rfqs : []);
      } else if (view === "my-orders" || view === "supplier-orders") {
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

  async function openOrder(order: PurchaseOrder) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/market/orders?orderId=" + encodeURIComponent(order.id), {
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

  async function createSampleRequest(event: FormEvent<HTMLFormElement>, productId: string) {
    event.preventDefault();
    const ok = await sampleAction({ productId, quantity: sampleQuantity, message: sampleMessage }, "POST");
    if (ok) {
      setSampleFor("");
      setSampleQuantity("1");
      setSampleMessage("");
    }
  }

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ok = await postAction({
      action: "createProduct",
      name: productName,
      description: productDescription,
      category: productCategory,
      price: productPrice,
      currency: productCurrency,
      moq: productMoq,
      listingExpiresAt: productExpiry ? new Date(productExpiry).toISOString() : null,
    });
    if (ok) {
      setProductName("");
      setProductDescription("");
      setProductCategory("");
      setProductPrice("");
      setProductMoq("1");
      setProductExpiry("");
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
  }

  return (
    <main className="module-page">
      <header className="module-page-header">
        <a href="/dashboard">← Workspace</a>
        <span>GLOBAL B2B COMMERCE</span>
        <h1>Market<span>.</span></h1>
        <p>Discover products, source suppliers, publish RFQs, and manage business quotations.</p>
      </header>

      <section className="module-panel">
        <div className="module-toolbar">
          <div>
            <h2>Marketplace</h2>
            <p>Explore supplier products and active sourcing requests.</p>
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

        {(view === "products" || view === "rfqs") && (
          <input
            aria-label="Search Market"
            placeholder={view === "products" ? "Search products, categories or suppliers" : "Search sourcing requests"}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        )}

        {loading ? <p>Loading Market…</p> : null}

        {!loading && view === "products" && (
          products.length === 0 ? <p>No products match your search yet.</p> : products.map((product) => (
            <article className="module-list-item" key={product.id}>
              <div className="min-w-0">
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
                    {rfq.status === "closed" && quote.status === "accepted" && (
                      <button type="button" disabled={busy} onClick={() => void orderAction({ quotationId: quote.id }, "POST")}>Create purchase order</button>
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

        {!loading && view === "my-products" && (
          products.length === 0 ? <p>Your company has no product listings yet.</p> : products.map((product) => (
            <article className="module-list-item" key={product.id}>
              <div>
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
