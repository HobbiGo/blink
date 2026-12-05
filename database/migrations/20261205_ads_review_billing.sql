-- BLINK Ads review audit and idempotent payment-provider events.
ALTER TABLE blink_market_campaigns
  ADD COLUMN IF NOT EXISTS reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS review_note VARCHAR(1000) NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS blink_ads_payment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider VARCHAR(48) NOT NULL,
  provider_event_id VARCHAR(180) NOT NULL,
  campaign_id UUID NOT NULL REFERENCES blink_market_campaigns(id) ON DELETE RESTRICT,
  payload_hash VARCHAR(128) NOT NULL,
  signature_verified BOOLEAN NOT NULL DEFAULT FALSE,
  processing_status VARCHAR(16) NOT NULL DEFAULT 'received'
    CHECK (processing_status IN ('received','processed','ignored','failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  UNIQUE(provider,provider_event_id)
);

CREATE INDEX IF NOT EXISTS blink_ads_payment_events_campaign_idx
  ON blink_ads_payment_events(campaign_id,created_at DESC);
