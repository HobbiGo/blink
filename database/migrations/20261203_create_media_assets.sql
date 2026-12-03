-- BLINK media metadata for Cloudflare R2 objects.
-- Run this migration once against the BLINK Neon database.

CREATE TABLE IF NOT EXISTS media_assets (
  id UUID PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category VARCHAR(24) NOT NULL
    CHECK (category IN ('feed', 'product', 'company', 'avatar')),
  object_key TEXT NOT NULL UNIQUE,
  public_url TEXT NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  media_type VARCHAR(10) NOT NULL
    CHECK (media_type IN ('image', 'video')),
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS media_assets_user_created_idx
  ON media_assets (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS media_assets_category_created_idx
  ON media_assets (category, created_at DESC);
