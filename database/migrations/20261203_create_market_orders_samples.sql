-- BLINK Market purchase orders, immutable status history and sample requests.
CREATE TABLE IF NOT EXISTS blink_purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rfq_id UUID NOT NULL REFERENCES blink_rfqs(id) ON DELETE RESTRICT,
  quotation_id UUID NOT NULL UNIQUE REFERENCES blink_quotations(id) ON DELETE RESTRICT,
  buyer_company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  supplier_company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status VARCHAR(32) NOT NULL DEFAULT 'pending_supplier_confirmation'
    CHECK (status IN ('pending_supplier_confirmation','confirmed','rejected','cancelled','in_fulfillment','shipped','delivered','completed')),
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  total_amount NUMERIC(18,2) NOT NULL CHECK (total_amount >= 0),
  expected_delivery_at TIMESTAMPTZ,
  terms TEXT NOT NULL DEFAULT '',
  supplier_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmed_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  CONSTRAINT blink_purchase_orders_distinct_companies CHECK (buyer_company_id <> supplier_company_id)
);

CREATE INDEX IF NOT EXISTS blink_purchase_orders_buyer_idx
  ON blink_purchase_orders (buyer_company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS blink_purchase_orders_supplier_idx
  ON blink_purchase_orders (supplier_company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS blink_purchase_orders_status_idx
  ON blink_purchase_orders (status, updated_at DESC);

CREATE TABLE IF NOT EXISTS blink_purchase_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES blink_purchase_orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES blink_products(id) ON DELETE SET NULL,
  description VARCHAR(500) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(18,2) NOT NULL CHECK (unit_price >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  line_total NUMERIC(18,2) NOT NULL CHECK (line_total >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS blink_purchase_order_items_order_idx
  ON blink_purchase_order_items (order_id);

CREATE TABLE IF NOT EXISTS blink_order_status_history (
  id BIGSERIAL PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES blink_purchase_orders(id) ON DELETE CASCADE,
  changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  from_status VARCHAR(32),
  to_status VARCHAR(32) NOT NULL,
  note VARCHAR(1000) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS blink_order_status_history_order_idx
  ON blink_order_status_history (order_id, created_at DESC);

CREATE TABLE IF NOT EXISTS blink_sample_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES blink_products(id) ON DELETE RESTRICT,
  buyer_company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  supplier_company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  requested_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  message TEXT NOT NULL DEFAULT '',
  sample_cost NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (sample_cost >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected','shipped','received','cancelled')),
  supplier_note TEXT NOT NULL DEFAULT '',
  tracking_reference VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT blink_sample_requests_distinct_companies CHECK (buyer_company_id <> supplier_company_id)
);

CREATE INDEX IF NOT EXISTS blink_sample_requests_buyer_idx
  ON blink_sample_requests (buyer_company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS blink_sample_requests_supplier_idx
  ON blink_sample_requests (supplier_company_id, created_at DESC);

CREATE TABLE IF NOT EXISTS blink_sample_status_history (
  id BIGSERIAL PRIMARY KEY,
  sample_request_id UUID NOT NULL REFERENCES blink_sample_requests(id) ON DELETE CASCADE,
  changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  from_status VARCHAR(16),
  to_status VARCHAR(16) NOT NULL,
  note VARCHAR(1000) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS blink_sample_status_history_request_idx
  ON blink_sample_status_history (sample_request_id, created_at DESC);
