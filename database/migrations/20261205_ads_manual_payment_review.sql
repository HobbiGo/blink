-- Manual bank transfer submissions for Ads campaigns.
CREATE TABLE IF NOT EXISTS blink_manual_ads_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES blink_market_campaigns(id) ON DELETE RESTRICT,
  payer_company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  submitted_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  transfer_reference VARCHAR(160) NOT NULL,
  payer_note VARCHAR(1000),
  status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','verified','rejected')),
  reviewed_by INTEGER REFERENCES users(id) ON DELETE RESTRICT,
  reviewed_at TIMESTAMPTZ,
  reviewer_note VARCHAR(1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS blink_manual_ads_payments_campaign_idx
  ON blink_manual_ads_payments(campaign_id,created_at DESC);
CREATE INDEX IF NOT EXISTS blink_manual_ads_payments_status_idx
  ON blink_manual_ads_payments(status,created_at ASC);
