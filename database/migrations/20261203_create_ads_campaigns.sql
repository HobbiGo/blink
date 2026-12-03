-- BLINK Ads and product promotions.
-- Campaign billing/review are explicit; drafts are never delivered or marked paid automatically.
ALTER TABLE media_assets DROP CONSTRAINT IF EXISTS media_assets_category_check;
ALTER TABLE media_assets
  ADD CONSTRAINT media_assets_category_check
  CHECK (category IN ('feed', 'product', 'company', 'avatar', 'ad'));

CREATE TABLE IF NOT EXISTS blink_market_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_type VARCHAR(24) NOT NULL
    CHECK (campaign_type IN ('advertisement', 'product_promotion')),
  product_id UUID REFERENCES blink_products(id) ON DELETE SET NULL,
  name VARCHAR(160) NOT NULL,
  headline VARCHAR(180) NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  placement VARCHAR(24) NOT NULL DEFAULT 'feed'
    CHECK (placement IN ('feed', 'marketplace', 'sidebar')),
  creative_media_id UUID NOT NULL REFERENCES media_assets(id) ON DELETE RESTRICT,
  destination_url TEXT,
  duration_days INTEGER NOT NULL
    CHECK (duration_days IN (1, 3, 7, 14, 30, 90)),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  budget_amount NUMERIC(18,2) NOT NULL DEFAULT 0
    CHECK (budget_amount >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  status VARCHAR(16) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'scheduled', 'active', 'paused', 'completed', 'cancelled')),
  review_status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending', 'approved', 'rejected')),
  billing_status VARCHAR(16) NOT NULL DEFAULT 'unpaid'
    CHECK (billing_status IN ('unpaid', 'pending', 'paid', 'failed', 'refunded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT blink_market_campaign_end_after_start CHECK (ends_at > starts_at),
  CONSTRAINT blink_market_campaign_duration_match CHECK (
    ends_at = starts_at + (duration_days * INTERVAL '1 day')
  ),
  CONSTRAINT blink_market_campaign_product_required CHECK (
    campaign_type <> 'product_promotion' OR product_id IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS blink_market_campaigns_company_idx
  ON blink_market_campaigns (company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS blink_market_campaigns_delivery_idx
  ON blink_market_campaigns (placement, status, starts_at, ends_at)
  WHERE review_status = 'approved' AND billing_status = 'paid';
