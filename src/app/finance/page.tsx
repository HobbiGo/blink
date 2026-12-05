"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useGlobalLanguage } from "@/components/GlobalLanguageProvider";

type Invoice = {
  id: string;
  invoice_number: string;
  status: string;
  currency: string;
  subtotal: string;
  tax_amount: string;
  total_amount: string;
  due_at: string;
  created_at: string;
  issued_at: string | null;
  buyer_approved_at: string | null;
  buyer_company: string;
  supplier_company: string;
  viewer_side: "buyer" | "supplier";
};

type ReadyOrder = {
  id: string;
  status: string;
  currency: string;
  total_amount: string;
  buyer_company: string;
  item_count: number;
};

type InvoiceItem = {
  id: string;
  description: string;
  quantity: number;
  unit_price: string;
  currency: string;
  line_total: string;
};

type InvoiceEvent = {
  id: number;
  from_status: string | null;
  to_status: string;
  note: string;
  changed_by_name: string;
  created_at: string;
};

type LedgerEntry = {
  id: number;
  account_code: string;
  debit_amount: string;
  credit_amount: string;
  currency: string;
  description: string;
  created_at: string;
  source_type: string;
  source_reference: string;
};

type LogisticsCost = {
  id: string;
  shipment_id: string;
  charge_type: string;
  payee_name: string;
  amount: string;
  currency: string;
  payment_status: string;
  source: string;
  external_reference: string | null;
  created_at: string;
  paid_at: string | null;
  tracking_number: string;
  carrier: string;
  shipment_status: string;
  order_id: string;
  payer_company: string;
  viewer_side: "payer" | "counterparty";
};

function localDateTimeValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0,16);
}

function dateLabel(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
}

export default function FinancePage() {
  const { t } = useGlobalLanguage();
  const [view,setView]=useState<"invoices"|"ready"|"ledger"|"logistics">("invoices");
  const [invoices,setInvoices]=useState<Invoice[]>([]);
  const [readyOrders,setReadyOrders]=useState<ReadyOrder[]>([]);
  const [ledgerEntries,setLedgerEntries]=useState<LedgerEntry[]>([]);
  const [logisticsCosts,setLogisticsCosts]=useState<LogisticsCost[]>([]);
  const [receivables,setReceivables]=useState("0");
  const [payables,setPayables]=useState("0");
  const [selectedInvoice,setSelectedInvoice]=useState<Invoice|null>(null);
  const [invoiceItems,setInvoiceItems]=useState<InvoiceItem[]>([]);
  const [invoiceEvents,setInvoiceEvents]=useState<InvoiceEvent[]>([]);
  const [taxByOrder,setTaxByOrder]=useState<Record<string,string>>({});
  const [dueByOrder,setDueByOrder]=useState<Record<string,string>>({});
  const [termsByOrder,setTermsByOrder]=useState<Record<string,string>>({});
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [disputeReason,setDisputeReason]=useState("");

  const load=useCallback(async()=>{
    setLoading(true);
    setError("");
    try {
      const [invoiceResponse,orderResponse,ledgerResponse,logisticsResponse]=await Promise.all([
        fetch("/api/finance",{credentials:"same-origin",cache:"no-store"}),
        fetch("/api/finance?view=orders-to-invoice",{credentials:"same-origin",cache:"no-store"}),
        fetch("/api/finance?view=ledger",{credentials:"same-origin",cache:"no-store"}),
        fetch("/api/finance?view=logistics-costs",{credentials:"same-origin",cache:"no-store"}),
      ]);
      const [invoiceData,orderData,ledgerData,logisticsData]=await Promise.all([
        invoiceResponse.json(),orderResponse.json(),ledgerResponse.json(),logisticsResponse.json(),
      ]);
      if(!invoiceResponse.ok)throw new Error(invoiceData.error||"Unable to load invoices.");
      if(!orderResponse.ok)throw new Error(orderData.error||"Unable to load eligible orders.");
      if(!ledgerResponse.ok)throw new Error(ledgerData.error||"Unable to load ledger.");
      if(!logisticsResponse.ok)throw new Error(logisticsData.error||"Unable to load Logistics costs.");
      setInvoices(Array.isArray(invoiceData.invoices)?invoiceData.invoices:[]);
      setReadyOrders(Array.isArray(orderData.orders)?orderData.orders:[]);
      setLedgerEntries(Array.isArray(ledgerData.entries)?ledgerData.entries:[]);
      setLogisticsCosts(Array.isArray(logisticsData.costs)?logisticsData.costs:[]);
      setReceivables(String(ledgerData.outstandingReceivables||"0"));
      setPayables(String(ledgerData.outstandingPayables||"0"));
    } catch(err) {
      setError(err instanceof Error?err.message:"Unable to load Finance.");
    } finally {
      setLoading(false);
    }
  },[]);

  useEffect(()=>{void load();},[load]);

  async function openInvoice(invoice:Invoice) {
    setBusy(true);
    setError("");
    try {
      const response=await fetch("/api/finance?invoiceId="+encodeURIComponent(invoice.id),{
        credentials:"same-origin",cache:"no-store",
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Unable to load invoice.");
      setSelectedInvoice(data.invoice);
      setInvoiceItems(Array.isArray(data.items)?data.items:[]);
      setInvoiceEvents(Array.isArray(data.events)?data.events:[]);
    } catch(err) {
      setError(err instanceof Error?err.message:"Unable to load invoice.");
    } finally {
      setBusy(false);
    }
  }

  async function createInvoice(event:FormEvent<HTMLFormElement>,order:ReadyOrder) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const dueAt=dueByOrder[order.id]||localDateTimeValue(new Date(Date.now()+30*24*60*60*1000));
      const response=await fetch("/api/finance",{
        method:"POST",credentials:"same-origin",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          action:"createInvoice",
          orderId:order.id,
          taxAmount:taxByOrder[order.id]||"0",
          dueAt:new Date(dueAt).toISOString(),
          terms:termsByOrder[order.id]||"",
        }),
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Unable to create invoice.");
      setNotice(data.notice||"Invoice draft created.");
      await load();
    } catch(err) {
      setError(err instanceof Error?err.message:"Unable to create invoice.");
    } finally {
      setBusy(false);
    }
  }

  async function invoiceAction(invoiceId:string,action:"issueInvoice"|"voidInvoice"|"disputeInvoice"|"approveInvoice",reason="") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response=await fetch("/api/finance",{
        method:"PATCH",credentials:"same-origin",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({invoiceId,action,reason}),
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Unable to update invoice.");
      setNotice(action==="issueInvoice"?"Invoice issued to the buyer.":action==="approveInvoice"?"Invoice approved. The supplier can now request payment.":action==="disputeInvoice"?"Invoice dispute submitted to the supplier.":"Invoice voided.");
      setDisputeReason("");
      await load();
      if(selectedInvoice?.id===invoiceId) {
        const latest=invoices.find((invoice)=>invoice.id===invoiceId);
        if(latest) await openInvoice(latest);
      }
    } catch(err) {
      setError(err instanceof Error?err.message:"Unable to update invoice.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="module-page">
      <header className="module-page-header">
        <a href="/dashboard">← Workspace</a>
        <span>INVOICES & FINANCIAL RECORDS</span>
        <h1>BLIN9 {t("finance")}<span>.</span></h1>
        <p>Prepare invoices from purchase orders, track outstanding balances, and review verified ledger entries.</p>
      </header>

      <section className="module-panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-semibold">Manual bank transfer</h2><p className="text-sm text-slate-400">Submit and track bank transfers, or review pending payments if authorized.</p></div>
          <a className="module-chip" href="/finance/manual-payments">Open manual payments →</a>
        </div>
      </section>

      <section className="module-panel">
        <p className="text-sm leading-6 text-amber-200/80">BLINK Preview uses manual bank transfer. The buyer must approve an invoice, submit a transfer reference, and wait for an authorized Finance reviewer to verify funds in the receiving account. Only reviewer verification marks the invoice paid and posts balanced ledger entries.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
            <small className="text-slate-400">Outstanding receivables</small>
            <h2 className="mt-2 text-2xl text-white">{receivables}</h2>
            <small className="text-slate-500">Issued / overdue invoices owed to this company</small>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
            <small className="text-slate-400">Outstanding payables</small>
            <h2 className="mt-2 text-2xl text-white">{payables}</h2>
            <small className="text-slate-500">Issued / overdue invoices owed by this company</small>
          </div>
        </div>
      </section>

      <section className="module-panel">
        <div className="module-toolbar" role="tablist" aria-label="Finance sections">
          <button type="button" className="module-chip" aria-pressed={view==="invoices"} onClick={()=>setView("invoices")}>Invoices</button>
          <button type="button" className="module-chip" aria-pressed={view==="ready"} onClick={()=>setView("ready")}>Ready to invoice</button>
          <button type="button" className="module-chip" aria-pressed={view==="ledger"} onClick={()=>setView("ledger")}>Ledger</button>
          <button type="button" className="module-chip" aria-pressed={view==="logistics"} onClick={()=>setView("logistics")}>Logistics costs</button>
        </div>

        {loading ? <p>Loading Finance…</p> : null}

        {!loading && view==="invoices" && (
          invoices.length===0?<p>No invoices yet.</p>:invoices.map((invoice)=>(
            <article className="module-list-item" key={invoice.id}>
              <div className="min-w-0">
                <h3>{invoice.invoice_number}</h3>
                <p>{invoice.viewer_side==="buyer"?"From: "+invoice.supplier_company:"To: "+invoice.buyer_company}</p>
                <small>{invoice.currency} {invoice.total_amount} · {invoice.status} · {invoice.buyer_approved_at?"Buyer approved":"Awaiting buyer approval"}</small>
                <small>Due: {dateLabel(invoice.due_at)} · Issued: {dateLabel(invoice.issued_at)}</small>
              </div>
              <div className="flex flex-col items-end gap-2">
                <button type="button" className="module-chip" disabled={busy} onClick={()=>void openInvoice(invoice)}>Details</button>
                {invoice.viewer_side==="supplier"&&invoice.status==="draft"&&(
                  <button disabled={busy} onClick={()=>void invoiceAction(invoice.id,"issueInvoice")}>Issue invoice</button>
                )}
                {invoice.viewer_side==="supplier"&&["draft","issued","overdue","disputed"].includes(invoice.status)&&(
                  <button type="button" className="module-chip" disabled={busy} onClick={()=>void invoiceAction(invoice.id,"voidInvoice")}>Void</button>
                )}
              </div>
            </article>
          ))
        )}

        {!loading && view==="ready" && (
          readyOrders.length===0?<p>No eligible purchase orders are waiting for an invoice.</p>:readyOrders.map((order)=>(
            <article className="module-list-item" key={order.id}>
              <div className="min-w-0">
                <h3>Order {order.id.slice(0,8).toUpperCase()}</h3>
                <p>Buyer: {order.buyer_company}</p>
                <small>{order.currency} {order.total_amount} · {order.item_count} item(s) · {order.status.replaceAll("_"," ")}</small>
              </div>
              <form onSubmit={(event)=>void createInvoice(event,order)} className="grid w-full gap-2">
                <div className="module-inline-fields">
                  <input aria-label="Tax amount" type="number" min="0" step="0.01" placeholder="Tax amount" value={taxByOrder[order.id]||"0"} onChange={(event)=>setTaxByOrder((current)=>({...current,[order.id]:event.target.value}))}/>
                  <input aria-label="Invoice due date" type="datetime-local" value={dueByOrder[order.id]||""} onChange={(event)=>setDueByOrder((current)=>({...current,[order.id]:event.target.value}))}/>
                </div>
                <textarea aria-label="Invoice terms" placeholder="Invoice terms (optional)" value={termsByOrder[order.id]||""} onChange={(event)=>setTermsByOrder((current)=>({...current,[order.id]:event.target.value}))} maxLength={3000} rows={2}/>
                <button disabled={busy}>Create invoice draft</button>
              </form>
            </article>
          ))
        )}

        {!loading && view==="logistics" && (
          logisticsCosts.length===0?<p>No shipment charges have been recorded yet. Charges entered in Logistics will appear here for Finance reconciliation.</p>:logisticsCosts.map((cost)=>(
            <article className="module-list-item" key={cost.id}>
              <div className="min-w-0">
                <h3>{cost.charge_type.replaceAll("_"," ")} · {cost.currency} {cost.amount}</h3>
                <p>Payer: {cost.payer_company} · Payee: {cost.payee_name||"Not specified"}</p>
                <small>{cost.carrier} · {cost.tracking_number} · Order {cost.order_id.slice(0,8).toUpperCase()}</small>
                <small>{cost.payment_status.replaceAll("_"," ")} · {cost.source} · {dateLabel(cost.created_at)}</small>
                {cost.external_reference&&<small>Reference: {cost.external_reference}</small>}
              </div>
              <a className="module-chip" href="/logistics">Open Logistics</a>
            </article>
          ))
        )}

        {!loading && view==="ledger" && (
          ledgerEntries.length===0?<p>No verified ledger entries yet. Entries will appear after payment provider verification is connected.</p>:ledgerEntries.map((entry)=>(
            <article className="module-list-item" key={entry.id}>
              <div>
                <h3>{entry.account_code.replaceAll("_"," ")}</h3>
                <p>{entry.description||entry.source_reference}</p>
                <small>{entry.source_type} · {dateLabel(entry.created_at)}</small>
              </div>
              <strong>{entry.debit_amount!=="0"?`DR ${entry.currency} ${entry.debit_amount}`:`CR ${entry.currency} ${entry.credit_amount}`}</strong>
            </article>
          ))
        )}
      </section>

      {selectedInvoice&&(
        <section className="module-panel">
          <div className="module-toolbar">
            <div>
              <h2>{selectedInvoice.invoice_number}</h2>
              <p>{selectedInvoice.buyer_company} → {selectedInvoice.supplier_company}</p>
            </div>
            <button type="button" className="module-chip" onClick={()=>setSelectedInvoice(null)}>Close</button>
          </div>
          <p className="text-sm">Status: {selectedInvoice.status} · Due: {dateLabel(selectedInvoice.due_at)}</p>
          {invoiceItems.map((item)=>(
            <article className="module-list-item" key={item.id}>
              <div><strong>{item.description}</strong><small>Quantity {item.quantity} · {item.currency} {item.unit_price} each</small></div>
              <strong>{item.currency} {item.line_total}</strong>
            </article>
          ))}
          <div className="module-list-item"><span>Subtotal</span><strong>{selectedInvoice.currency} {selectedInvoice.subtotal}</strong></div>
          <div className="module-list-item"><span>Tax</span><strong>{selectedInvoice.currency} {selectedInvoice.tax_amount}</strong></div>
          <div className="module-list-item"><span>Total</span><strong>{selectedInvoice.currency} {selectedInvoice.total_amount}</strong></div>
          <h3>Invoice history</h3>
          {invoiceEvents.map((event)=>(
            <article className="module-list-item" key={event.id}>
              <div><strong>{event.to_status}</strong><small>{event.changed_by_name} · {dateLabel(event.created_at)}</small><p>{event.note}</p></div>
            </article>
          ))}
          {selectedInvoice.viewer_side==="buyer"&&["issued","overdue"].includes(selectedInvoice.status)&&!selectedInvoice.buyer_approved_at&&(
            <div className="mt-4 grid gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4">
              <h3 className="font-semibold text-emerald-100">Review and approve invoice</h3>
              <p className="text-xs leading-5 text-slate-400">Approval confirms that your company has reviewed the invoice. It does not collect payment or mark the invoice as paid.</p>
              <button type="button" className="module-chip justify-self-start" disabled={busy} onClick={()=>void invoiceAction(selectedInvoice.id,"approveInvoice")}>Approve invoice for payment</button>
            </div>
          )}
          {selectedInvoice.viewer_side==="buyer"&&["issued","overdue"].includes(selectedInvoice.status)&&(
            <div className="mt-4 grid gap-2 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4">
              <h3 className="font-semibold text-amber-100">Dispute this invoice</h3>
              <p className="text-xs leading-5 text-slate-400">If the amount, items, or terms are incorrect, send a reason to the supplier. A dispute does not make or reverse a payment.</p>
              <textarea aria-label="Invoice dispute reason" value={disputeReason} onChange={(event)=>setDisputeReason(event.target.value)} maxLength={1000} minLength={8} rows={3} placeholder="Explain what needs to be reviewed (at least 8 characters)." />
              <button type="button" className="module-chip justify-self-start" disabled={busy||disputeReason.trim().length<8} onClick={()=>void invoiceAction(selectedInvoice.id,"disputeInvoice",disputeReason.trim())}>Submit invoice dispute</button>
            </div>
          )}
          {selectedInvoice.viewer_side==="buyer"&&selectedInvoice.status!=="paid"&&selectedInvoice.buyer_approved_at&&["issued","overdue"].includes(selectedInvoice.status)&&(
            <div className="mt-3 rounded-xl border border-sky-400/20 bg-sky-400/5 p-4">
              <p className="text-sm text-slate-300">This invoice is approved. Submit your bank transfer reference for manual verification; the invoice will remain unpaid until a BLINK reviewer confirms the funds.</p>
              <a className="module-chip mt-3 inline-flex" href="/finance/manual-payments">Open manual payment →</a>
            </div>
          )}
        </section>
      )}

      {error&&<p role="alert" className="text-sm text-rose-300">{error}</p>}
      {notice&&<p role="status" className="text-sm text-emerald-300">{notice}</p>}
    </main>
  );
}
