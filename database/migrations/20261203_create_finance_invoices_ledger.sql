-- BLINK Finance invoice lifecycle and provider-verified ledger foundation.
-- Payment success is never marked manually; only a verified provider webhook may post ledger entries.
CREATE TABLE IF NOT EXISTS blink_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number VARCHAR(48) NOT NULL UNIQUE,
  purchase_order_id UUID NOT NULL UNIQUE REFERENCES blink_purchase_orders(id) ON DELETE RESTRICT,
  buyer_company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  supplier_company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  issued_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  currency CHAR(3) NOT NULL,
  subtotal NUMERIC(18,2) NOT NULL CHECK (subtotal >= 0),
  tax_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount NUMERIC(18,2) NOT NULL CHECK (total_amount >= 0),
  due_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','issued','overdue','paid','void','disputed')),
  terms TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  issued_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  CONSTRAINT blink_invoice_distinct_companies CHECK (buyer_company_id <> supplier_company_id),
  CONSTRAINT blink_invoice_total_matches CHECK (total_amount = subtotal + tax_amount)
);

CREATE INDEX IF NOT EXISTS blink_invoices_supplier_idx
  ON blink_invoices (supplier_company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS blink_invoices_buyer_idx
  ON blink_invoices (buyer_company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS blink_invoices_due_idx
  ON blink_invoices (status, due_at);

CREATE TABLE IF NOT EXISTS blink_invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES blink_invoices(id) ON DELETE CASCADE,
  product_id UUID REFERENCES blink_products(id) ON DELETE SET NULL,
  description VARCHAR(500) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(18,2) NOT NULL CHECK (unit_price >= 0),
  currency CHAR(3) NOT NULL,
  line_total NUMERIC(18,2) NOT NULL CHECK (line_total >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS blink_invoice_items_invoice_idx
  ON blink_invoice_items (invoice_id);

CREATE TABLE IF NOT EXISTS blink_invoice_events (
  id BIGSERIAL PRIMARY KEY,
  invoice_id UUID NOT NULL REFERENCES blink_invoices(id) ON DELETE CASCADE,
  changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  from_status VARCHAR(16),
  to_status VARCHAR(16) NOT NULL,
  note VARCHAR(1000) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS blink_invoice_events_invoice_idx
  ON blink_invoice_events (invoice_id, created_at ASC);

CREATE TABLE IF NOT EXISTS blink_payment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider VARCHAR(48) NOT NULL,
  provider_event_id VARCHAR(180) NOT NULL,
  invoice_id UUID REFERENCES blink_invoices(id) ON DELETE RESTRICT,
  payload_hash VARCHAR(128) NOT NULL,
  signature_verified BOOLEAN NOT NULL DEFAULT FALSE,
  processing_status VARCHAR(16) NOT NULL DEFAULT 'received'
    CHECK (processing_status IN ('received','processed','ignored','failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  UNIQUE(provider,provider_event_id)
);

CREATE TABLE IF NOT EXISTS blink_ledger_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type VARCHAR(24) NOT NULL
    CHECK (source_type IN ('invoice_payment','refund','adjustment')),
  source_reference VARCHAR(180) NOT NULL UNIQUE,
  currency CHAR(3) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'posted'
    CHECK (status IN ('posted','reversed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS blink_ledger_entries (
  id BIGSERIAL PRIMARY KEY,
  transaction_id UUID NOT NULL REFERENCES blink_ledger_transactions(id) ON DELETE RESTRICT,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  invoice_id UUID REFERENCES blink_invoices(id) ON DELETE RESTRICT,
  account_code VARCHAR(32) NOT NULL
    CHECK (account_code IN ('accounts_receivable','accounts_payable','cash','sales_revenue','refunds')),
  debit_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (debit_amount >= 0),
  credit_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (credit_amount >= 0),
  currency CHAR(3) NOT NULL,
  description VARCHAR(500) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT blink_ledger_entry_one_side CHECK (
    (debit_amount > 0 AND credit_amount = 0)
    OR (credit_amount > 0 AND debit_amount = 0)
  )
);

CREATE INDEX IF NOT EXISTS blink_ledger_entries_company_idx
  ON blink_ledger_entries (company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS blink_ledger_entries_transaction_idx
  ON blink_ledger_entries (transaction_id);
