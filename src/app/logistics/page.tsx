"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useGlobalLanguage } from "@/components/GlobalLanguageProvider";

type ReadyOrder = {
  id: string;
  total_amount: string;
  currency: string;
  buyer_company: string;
  item_count: number;
};

type Shipment = {
  id: string;
  order_id: string;
  carrier: string;
  tracking_number: string;
  tracking_url: string | null;
  status: "in_transit" | "delivered" | "exception" | "returned";
  shipped_at: string;
  delivered_at: string | null;
  buyer_company: string;
  supplier_company: string;
  viewer_side: "buyer" | "supplier";
  total_amount: string;
  currency: string;
};

type ShipmentEvent = {
  id: number;
  status: string;
  note: string;
  location: string | null;
  source: string;
  reported_by_name: string;
  created_at: string;
};

type ShipmentCharge = {
  id: string;
  charge_type: string;
  payee_name: string;
  amount: string;
  currency: string;
  payment_status: string;
  source: string;
  external_reference: string | null;
  created_at: string;
  payer_company: string;
  payee_display: string;
};

function dateLabel(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
}

export default function LogisticsPage() {
  const { t } = useGlobalLanguage();
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [readyOrders, setReadyOrders] = useState<ReadyOrder[]>([]);
  const [selectedShipment, setSelectedShipment] = useState<Shipment | null>(null);
  const [events, setEvents] = useState<ShipmentEvent[]>([]);
  const [charges, setCharges] = useState<ShipmentCharge[]>([]);
  const [chargeType, setChargeType] = useState("shipping");
  const [chargePayee, setChargePayee] = useState("");
  const [chargeAmount, setChargeAmount] = useState("");
  const [chargeCurrency, setChargeCurrency] = useState("IDR");
  const [chargeReference, setChargeReference] = useState("");
  const [chargePayerSide, setChargePayerSide] = useState<"buyer"|"supplier">("buyer");
  const [shipFor, setShipFor] = useState("");
  const [carrier, setCarrier] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [shipNote, setShipNote] = useState("");
  const [shipLocation, setShipLocation] = useState("");
  const [updateFor, setUpdateFor] = useState("");
  const [updateStatus, setUpdateStatus] = useState("in_transit");
  const [updateNote, setUpdateNote] = useState("");
  const [updateLocation, setUpdateLocation] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/logistics", { credentials:"same-origin",cache:"no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load Logistics.");
      setShipments(Array.isArray(data.shipments) ? data.shipments : []);
      setReadyOrders(Array.isArray(data.readyOrders) ? data.readyOrders : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load Logistics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function createShipment(event: FormEvent<HTMLFormElement>, orderId: string) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/logistics", {
        method:"POST",
        credentials:"same-origin",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          action:"createShipment",orderId,carrier,trackingNumber,trackingUrl, note:shipNote,location:shipLocation,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to record shipment.");
      setNotice("Shipment recorded. Tracking details are supplier-provided, not carrier-verified.");
      setShipFor("");
      setCarrier("");
      setTrackingNumber("");
      setTrackingUrl("");
      setShipNote("");
      setShipLocation("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to record shipment.");
    } finally {
      setBusy(false);
    }
  }

  async function openShipment(shipment: Shipment) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/logistics?shipmentId=" + encodeURIComponent(shipment.id), {
        credentials:"same-origin",cache:"no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load shipment details.");
      setSelectedShipment(data.shipment);
      setEvents(Array.isArray(data.events) ? data.events : []);
      setCharges(Array.isArray(data.charges) ? data.charges : []);
      setChargeCurrency(data.shipment?.currency || "IDR");
      setChargePayerSide(data.shipment?.viewer_side === "supplier" ? "supplier" : "buyer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load shipment details.");
    } finally {
      setBusy(false);
    }
  }

  async function recordShipmentCharge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedShipment) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/logistics", {
        method:"POST",credentials:"same-origin",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          action:"recordCharge",shipmentId:selectedShipment.id,chargeType,
          payeeName:chargePayee,amount:chargeAmount,currency:chargeCurrency,
          externalReference:chargeReference,payerSide:chargePayerSide,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to record shipment charge.");
      setNotice(data.notice || "Charge recorded for Finance.");
      setChargePayee("");
      setChargeAmount("");
      setChargeReference("");
      await openShipment(selectedShipment);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to record shipment charge.");
    } finally {
      setBusy(false);
    }
  }

  async function updateShipment(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/logistics", {
        method:"PATCH",
        credentials:"same-origin",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update shipment.");
      setNotice("Shipment record updated.");
      setUpdateFor("");
      setUpdateNote("");
      setUpdateLocation("");
      await load();
      if (selectedShipment) await openShipment({ ...selectedShipment, ...data.shipment });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update shipment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="module-page">
      <header className="module-page-header">
        <a href="/dashboard">← Workspace</a>
        <span>ORDER FULFILLMENT & DELIVERY</span>
        <h1>BLIN9 {t("logistics")}<span>.</span></h1>
        <p>Record shipment references, track manual status updates, and confirm delivery against purchase orders.</p>
      </header>

      <section className="module-panel">
        <p className="text-sm leading-6 text-amber-200/80">Manual updates are labeled as manual. A carrier can send verified events to /api/webhooks/carriers using BLINK_CARRIER_WEBHOOK_SECRET and the x-blink-carrier-signature HMAC header; duplicate events are ignored.</p>
      </section>

      <section className="module-panel">
        <div className="module-toolbar">
          <div>
            <h2>Orders ready for dispatch</h2>
            <p>Supplier orders in fulfillment that do not yet have a shipment record.</p>
          </div>
          <span className="module-chip">{readyOrders.length}</span>
        </div>
        {loading ? <p>Loading orders…</p> : readyOrders.length === 0 ? (
          <p>No orders are currently waiting for shipment details.</p>
        ) : readyOrders.map((order) => (
          <article className="module-list-item" key={order.id}>
            <div>
              <h3>Order {order.id.slice(0,8).toUpperCase()}</h3>
              <p>Buyer: {order.buyer_company}</p>
              <small>{order.currency} {order.total_amount} · {order.item_count} item(s)</small>
            </div>
            <button type="button" className="module-chip" disabled={busy} onClick={() => setShipFor(shipFor === order.id ? "" : order.id)}>Record shipment</button>
            {shipFor === order.id && (
              <form onSubmit={(event) => void createShipment(event,order.id)} className="mt-3 grid w-full gap-2">
                <input aria-label="Carrier name" placeholder="Carrier or courier name" value={carrier} onChange={(event) => setCarrier(event.target.value)} maxLength={120} required />
                <input aria-label="Tracking number" placeholder="Tracking number" value={trackingNumber} onChange={(event) => setTrackingNumber(event.target.value)} maxLength={160} required />
                <input aria-label="Carrier tracking URL" type="url" placeholder="Carrier tracking URL (HTTPS)" value={trackingUrl} onChange={(event) => setTrackingUrl(event.target.value)} maxLength={1000} />
                <input aria-label="Dispatch location" placeholder="Dispatch location (optional)" value={shipLocation} onChange={(event) => setShipLocation(event.target.value)} maxLength={180} />
                <textarea aria-label="Dispatch note" placeholder="Dispatch note (optional)" value={shipNote} onChange={(event) => setShipNote(event.target.value)} maxLength={1000} rows={2} />
                <button disabled={busy}>Save shipment details</button>
              </form>
            )}
          </article>
        ))}
      </section>

      <section className="module-panel">
        <div className="module-toolbar">
          <h2>Shipment tracking</h2>
          <span className="module-chip">{shipments.length}</span>
        </div>
        {shipments.length === 0 ? <p>No shipment records yet.</p> : shipments.map((shipment) => (
          <article className="module-list-item" key={shipment.id}>
            <div className="min-w-0">
              <h3>{shipment.carrier} · {shipment.tracking_number}</h3>
              <p>{shipment.viewer_side === "buyer" ? "Supplier: " + shipment.supplier_company : "Buyer: " + shipment.buyer_company}</p>
              <small>Order {shipment.order_id.slice(0,8).toUpperCase()} · {shipment.status.replaceAll("_"," ")}</small>
              <small>Shipped: {dateLabel(shipment.shipped_at)} · Delivered: {dateLabel(shipment.delivered_at)}</small>
              {shipment.tracking_url && <a href={shipment.tracking_url} target="_blank" rel="noreferrer" className="text-xs text-blue-300 underline">Open carrier tracking page</a>}
            </div>
            <div className="flex flex-col items-end gap-2">
              <button type="button" className="module-chip" disabled={busy} onClick={() => void openShipment(shipment)}>Events</button>
              {shipment.viewer_side === "buyer" && shipment.status === "in_transit" && (
                <button disabled={busy} onClick={() => void updateShipment({action:"confirmDelivery",shipmentId:shipment.id})}>Confirm delivery</button>
              )}
              {shipment.status !== "delivered" && (
                <button type="button" className="module-chip" disabled={busy} onClick={() => setUpdateFor(updateFor === shipment.id ? "" : shipment.id)}>Add update</button>
              )}
            </div>
            {updateFor === shipment.id && (
              <form onSubmit={(event) => {
                event.preventDefault();
                void updateShipment({action:"addUpdate",shipmentId:shipment.id,status:updateStatus,note:updateNote,location:updateLocation});
              }} className="mt-3 grid w-full gap-2">
                <select aria-label="Tracking status" value={updateStatus} onChange={(event) => setUpdateStatus(event.target.value)}>
                  <option value="in_transit">In transit</option>
                  <option value="exception">Exception / delay</option>
                  <option value="returned">Returned</option>
                </select>
                <input aria-label="Update location" placeholder="Location (optional)" value={updateLocation} onChange={(event) => setUpdateLocation(event.target.value)} maxLength={180} />
                <textarea aria-label="Tracking update note" placeholder="Describe this tracking update" value={updateNote} onChange={(event) => setUpdateNote(event.target.value)} maxLength={1000} rows={2} />
                <button disabled={busy}>Save manual update</button>
              </form>
            )}
          </article>
        ))}
      </section>

      {selectedShipment && (
        <section className="module-panel">
          <div className="module-toolbar">
            <div>
              <h2>Tracking events · {selectedShipment.tracking_number}</h2>
              <p>{selectedShipment.carrier} · {selectedShipment.status}</p>
            </div>
            <button type="button" className="module-chip" onClick={() => setSelectedShipment(null)}>Close</button>
          </div>
          <div className="mt-4 grid gap-3 rounded-xl border border-white/10 p-4">
            <div>
              <h3 className="font-semibold">Shipment costs · Finance</h3>
              <p className="text-xs text-slate-400">Record freight, insurance, customs, or handling costs. These are tracked for reconciliation and are not automatically marked paid.</p>
            </div>
            {charges.length === 0 ? <p className="text-sm text-slate-400">No shipment costs recorded.</p> : charges.map((charge) => (
              <article className="module-list-item" key={charge.id}>
                <div>
                  <strong>{charge.charge_type.replaceAll("_"," ")} · {charge.currency} {charge.amount}</strong>
                  <small>Payee: {charge.payee_display || charge.payee_name} · Payer: {charge.payer_company}</small>
                  <small>{charge.payment_status.replaceAll("_"," ")} · {charge.source} · {dateLabel(charge.created_at)}</small>
                  {charge.external_reference && <small>Reference: {charge.external_reference}</small>}
                </div>
              </article>
            ))}
            <form onSubmit={(event) => void recordShipmentCharge(event)} className="grid gap-2">
              <h4 className="text-sm font-semibold">Add cost record</h4>
              <select aria-label="Charge type" value={chargeType} onChange={(event)=>setChargeType(event.target.value)}>
                <option value="shipping">Shipping / freight</option>
                <option value="insurance">Insurance</option>
                <option value="customs">Customs / duties</option>
                <option value="handling">Handling</option>
                <option value="other">Other</option>
              </select>
              <input aria-label="Payee name" placeholder="Payee / logistics provider name" value={chargePayee} onChange={(event)=>setChargePayee(event.target.value)} maxLength={180} required />
              <div className="grid grid-cols-2 gap-2">
                <input aria-label="Charge amount" type="number" min="0.01" step="0.01" placeholder="Amount" value={chargeAmount} onChange={(event)=>setChargeAmount(event.target.value)} required />
                <input aria-label="Currency code" placeholder="Currency (e.g. IDR)" value={chargeCurrency} onChange={(event)=>setChargeCurrency(event.target.value.toUpperCase().slice(0,3))} maxLength={3} required />
              </div>
              <select aria-label="Payer company side" value={chargePayerSide} onChange={(event)=>setChargePayerSide(event.target.value as "buyer"|"supplier")}>
                <option value="buyer">Buyer pays</option>
                <option value="supplier">Supplier pays</option>
              </select>
              <input aria-label="External cost reference" placeholder="Provider reference (optional)" value={chargeReference} onChange={(event)=>setChargeReference(event.target.value)} maxLength={180} />
              <button disabled={busy}>Save cost for Finance</button>
            </form>
          </div>
          {events.length === 0 ? <p>No tracking events yet.</p> : events.map((entry) => (
            <article className="module-list-item" key={entry.id}>
              <div>
                <strong>{entry.status.replaceAll("_"," ")}</strong>
                <p>{entry.note || "No note supplied."}</p>
                <small>{entry.location || "Location not supplied"} · {entry.reported_by_name} · {dateLabel(entry.created_at)}</small>
              </div>
              <span className="module-chip">{entry.source}</span>
            </article>
          ))}
        </section>
      )}

      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
    </main>
  );
}
