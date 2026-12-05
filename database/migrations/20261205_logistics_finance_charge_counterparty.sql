-- Make each shipment cost visible to both trading companies in Finance.
ALTER TABLE blink_shipment_charges
  ADD COLUMN IF NOT EXISTS counterparty_company_id UUID REFERENCES companies(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS blink_shipment_charges_counterparty_idx
  ON blink_shipment_charges(counterparty_company_id,created_at DESC);
