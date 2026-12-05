-- Buyer approval is a separate audit gate from invoice issue and payment.
ALTER TABLE blink_invoices
  ADD COLUMN IF NOT EXISTS buyer_approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS buyer_approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS blink_invoices_buyer_approval_idx
  ON blink_invoices (buyer_company_id, buyer_approved_at, updated_at DESC);
