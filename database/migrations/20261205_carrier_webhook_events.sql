-- Idempotent, signed carrier webhook receipts.
CREATE TABLE IF NOT EXISTS blink_carrier_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider VARCHAR(120) NOT NULL,
  provider_event_id VARCHAR(180) NOT NULL,
  shipment_id UUID NOT NULL REFERENCES blink_shipments(id) ON DELETE RESTRICT,
  payload_hash VARCHAR(128) NOT NULL,
  signature_verified BOOLEAN NOT NULL DEFAULT FALSE,
  processing_status VARCHAR(16) NOT NULL DEFAULT 'received'
    CHECK (processing_status IN ('received','processed','ignored','failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  UNIQUE(provider,provider_event_id)
);
CREATE INDEX IF NOT EXISTS blink_carrier_events_shipment_idx
  ON blink_carrier_events(shipment_id,created_at DESC);
