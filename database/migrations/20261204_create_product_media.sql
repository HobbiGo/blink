-- Product gallery attachments backed by authenticated Cloudflare R2 media assets.
-- Apply after 20261203_create_media_assets.sql and 20261204_expand_media_asset_categories.sql.

CREATE TABLE IF NOT EXISTS blink_product_media (
  id BIGSERIAL PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES blink_products(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media_assets(id) ON DELETE RESTRICT,
  position SMALLINT NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 4),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, media_id),
  UNIQUE (product_id, position)
);

CREATE INDEX IF NOT EXISTS blink_product_media_product_idx
  ON blink_product_media (product_id, position);
