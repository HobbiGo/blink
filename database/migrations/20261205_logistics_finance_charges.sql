-- Provider-neutral shipment charges that Finance can reconcile.
-- Additive migration; does not alter existing invoices or ledger entries.
CREATE TABLE IF NOT EXISTS blink_shipment_charges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES blink_shipments(id) ON DELETE RESTRICT,
  payer_company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  payee_company_id UUID REFERENCES companies(id) ON DELETE RESTRICT,
  payee_name VARCHAR(180) NOT NULL DEFAULT '',
  charge_type VARCHAR(24) NOT NULL DEFAULT 'shipping'
    CHECK (charge_type IN ('shipping','insurance','customs','handling','other')),
  amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
  currency CHAR(3) NOT NULL,
  payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid'
    CHECK (payment_status IN ('unpaid','pending_verification','paid','waived')),
  source VARCHAR(20) NOT NULL DEFAULT 'manual'
    CHECK (source IN ('manual','provider_api')),
  external_reference VARCHAR(180),
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS blink_shipment_charges_shipment_idx
  ON blink_shipment_charges(shipment_id,created_at DESC);
CREATE INDEX IF NOT EXISTS blink_shipment_charges_payer_status_idx
  ON blink_shipment_charges(payer_company_id,payment_status,created_at DESC);
CREATE INDEX IF NOT EXISTS blink_shipment_charges_payee_idx
  ON blink_shipment_charges(payee_company_id,created_at DESC);
