-- BLINK Logistics manual shipment records and immutable event history.
-- Carrier API verification is a separate integration; manually entered events remain labeled manual.
CREATE TABLE IF NOT EXISTS blink_shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES blink_purchase_orders(id) ON DELETE RESTRICT,
  carrier VARCHAR(120) NOT NULL,
  tracking_number VARCHAR(160) NOT NULL,
  tracking_url TEXT,
  status VARCHAR(24) NOT NULL DEFAULT 'in_transit'
    CHECK (status IN ('in_transit','delivered','exception','returned')),
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  shipped_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS blink_shipments_status_idx
  ON blink_shipments (status, updated_at DESC);

CREATE TABLE IF NOT EXISTS blink_shipment_events (
  id BIGSERIAL PRIMARY KEY,
  shipment_id UUID NOT NULL REFERENCES blink_shipments(id) ON DELETE CASCADE,
  status VARCHAR(24) NOT NULL
    CHECK (status IN ('in_transit','delivered','exception','returned')),
  note VARCHAR(1000) NOT NULL DEFAULT '',
  location VARCHAR(180),
  source VARCHAR(16) NOT NULL DEFAULT 'manual'
    CHECK (source IN ('manual','carrier_api')),
  reported_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS blink_shipment_events_shipment_idx
  ON blink_shipment_events (shipment_id, created_at ASC);
