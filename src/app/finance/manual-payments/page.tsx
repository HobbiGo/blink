"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

type Payment = {
  id: string;
  invoice_id?: string;
  campaign_id?: string;
  record_type: "invoice" | "ad_campaign";
  invoice_number: string;
  currency: string;
  total_amount: string;
  transfer_reference: string;
  payer_note?: string | null;
  status: "pending" | "verified" | "rejected";
  payer_company?: string;
  supplier_company?: string;
  submitted_by_name?: string;
  reviewer_note?: string | null;
  created_at: string;
};

type BankInstructions = {
  bankName: string;
  accountName: string;
  accountNumber: string;
  currency: string;
} | null;

export default function ManualPaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [queue, setQueue] = useState<Payment[]>([]);
  const [bank, setBank] = useState<BankInstructions>(null);
  const [reviewer, setReviewer] = useState(false);
  const [invoiceId, setInvoiceId] = useState("");
  const [campaignId, setCampaignId] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/finance/manual-payments", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load manual payments.");
      setReviewer(Boolean(data.reviewer));
      setPayments(Array.isArray(data.payments) ? data.payments : []);
      setQueue(Array.isArray(data.reviewQueue) ? data.reviewQueue : []);
      setBank(data.bankInstructions || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load manual payments.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/finance/manual-payments", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId: invoiceId.trim() || undefined, campaignId: campaignId.trim() || undefined, transferReference: reference, payerNote: note }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to submit transfer reference.");
      setNotice(data.message || "Payment submitted for review.");
      setInvoiceId(""); setCampaignId(""); setReference(""); setNote("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit payment.");
    } finally { setBusy(false); }
  }

  async function review(paymentId: string, recordType: "invoice" | "ad_campaign", action: "verify" | "reject") {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/finance/manual-payments", {
        method: "PATCH", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId, recordType, action, reviewerNote: reviewNotes[paymentId] || "" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to review payment.");
      setNotice(action === "verify" ? "Transfer verified. The invoice or campaign billing is marked paid and the ledger is posted." : "Payment submission rejected.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to review payment.");
    } finally { setBusy(false); }
  }

  return (
    <main className="module-page">
      <header className="module-page-header">
        <a href="/finance">← Finance</a>
        <span>MANUAL BANK TRANSFER</span>
        <h1>BLINK Payments<span>.</span></h1>
        <p>Submit a bank transfer reference and wait for an authorized BLINK reviewer to reconcile it.</p>
      </header>

      {!reviewer && (
        <>
          <section className="module-panel">
            <h2 className="text-lg font-semibold">Bank transfer instructions</h2>
            {bank ? (
              <div className="mt-3 grid gap-2">
                <p><span className="text-slate-400">Bank</span><br/><strong>{bank.bankName}</strong></p>
                <p><span className="text-slate-400">Account name</span><br/><strong>{bank.accountName}</strong></p>
                <p><span className="text-slate-400">Account number</span><br/><strong>{bank.accountNumber}</strong></p>
                <p><span className="text-slate-400">Currency</span><br/><strong>{bank.currency}</strong></p>
              </div>
            ) : (
              <p className="mt-2 text-amber-200">Bank details are not configured for Preview yet. No transfer should be made until BLINK publishes verified account details here.</p>
            )}
          </section>
          <section className="module-panel">
            <h2 className="text-lg font-semibold">Submit a transfer</h2>
            <form onSubmit={submit} className="mt-3 grid gap-3">
              <input aria-label="Invoice ID" value={invoiceId} onChange={(event) => setInvoiceId(event.target.value.trim())} placeholder="Invoice ID (UUID, if paying an invoice)" />
              <input aria-label="Ads campaign ID" value={campaignId} onChange={(event) => setCampaignId(event.target.value.trim())} placeholder="Ads campaign ID (UUID, if paying a campaign)" />
              <p className="text-xs text-slate-400">Enter one ID only: either an invoice or an Ads campaign. Campaigns still require Ads review approval before they can run.</p>
              <input required minLength={4} maxLength={160} aria-label="Bank transfer reference" value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Bank transfer reference / transaction ID" />
              <textarea maxLength={1000} rows={3} aria-label="Payment note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional note for the reviewer" />
              <button disabled={busy || !bank || (Boolean(invoiceId.trim()) === Boolean(campaignId.trim()))} type="submit">Submit for verification</button>
            </form>
            <p className="mt-3 text-xs text-slate-400">Submitting a reference does not mark an invoice as paid. A reviewer must independently confirm the funds in the receiving bank account.</p>
          </section>
          <section className="module-panel">
            <h2 className="text-lg font-semibold">Payment submissions</h2>
            {payments.length === 0 ? <p className="mt-3 text-slate-400">No manual payment submissions yet.</p> : payments.map((payment) => (
              <article className="module-list-item" key={payment.id}>
                <div><strong>{payment.record_type === "ad_campaign" ? "Ads campaign: " : "Invoice: "}{payment.invoice_number}</strong><p>{payment.currency} {payment.total_amount} · {payment.transfer_reference}</p><small>{payment.status} · {new Date(payment.created_at).toLocaleString()}</small></div>
                <span>{payment.status}</span>
              </article>
            ))}
          </section>
        </>
      )}

      {reviewer && (
        <section className="module-panel">
          <h2 className="text-lg font-semibold">Manual payment review queue</h2>
          <p className="mt-1 text-sm text-slate-400">Verify the transfer against the receiving bank statement before approving. Never rely on the payer statement alone.</p>
          {queue.length === 0 ? <p className="mt-3 text-slate-400">No pending payments.</p> : queue.map((payment) => (
            <article className="module-list-item" key={payment.id}>
              <div className="grid w-full gap-2">
                <strong>{payment.record_type === "ad_campaign" ? "Ads campaign: " : "Invoice: "}{payment.invoice_number} · {payment.currency} {payment.total_amount}</strong>
                <p>From: {payment.payer_company} · Supplier: {payment.supplier_company}</p>
                <p>Transfer reference: <strong>{payment.transfer_reference}</strong></p>
                <small>Submitted by {payment.submitted_by_name} · {new Date(payment.created_at).toLocaleString()}</small>
                {payment.payer_note && <p>{payment.payer_note}</p>}
                <textarea rows={2} maxLength={1000} aria-label="Reviewer note" placeholder="Required when rejecting; optional when verifying" value={reviewNotes[payment.id] || ""} onChange={(event) => setReviewNotes((current) => ({ ...current, [payment.id]: event.target.value }))} />
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy} onClick={() => void review(payment.id, payment.record_type, "verify")}>Verify bank transfer</button>
                  <button type="button" className="module-chip" disabled={busy || !(reviewNotes[payment.id] || "").trim()} onClick={() => void review(payment.id, payment.record_type, "reject")}>Reject</button>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
    </main>
  );
}
