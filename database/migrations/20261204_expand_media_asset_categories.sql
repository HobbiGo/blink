-- Align media asset categories with the authenticated upload API.
-- Safe to run after 20261203_create_media_assets.sql.

ALTER TABLE media_assets
  DROP CONSTRAINT IF EXISTS media_assets_category_check;

ALTER TABLE media_assets
  ADD CONSTRAINT media_assets_category_check
  CHECK (category IN ('feed', 'product', 'company', 'avatar', 'ad'));
