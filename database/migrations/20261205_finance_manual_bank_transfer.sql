-- Manual bank-transfer payments for BLINK Finance Preview.
-- A buyer submits a transfer reference; an authorized reviewer verifies it
-- against the receiving bank statement before the invoice is marked paid.
CREATE TABLE IF NOT EXISTS blink_manual_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES blink_invoices(id) ON DELETE RESTRICT,
  payer_company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  submitted_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  transfer_reference VARCHAR(160) NOT NULL,
  payer_note VARCHAR(1000),
  status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','verified','rejected')),
  reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  reviewer_note VARCHAR(1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS blink_manual_payments_one_pending_per_invoice
  ON blink_manual_payments(invoice_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS blink_manual_payments_review_queue_idx
  ON blink_manual_payments(status, created_at DESC);

CREATE INDEX IF NOT EXISTS blink_manual_payments_payer_idx
  ON blink_manual_payments(payer_company_id, created_at DESC);
