-- Attach uploaded R2 assets to published BLINK Feed posts.
-- The existing database may contain a legacy feed_post_media table. Preserve it
-- under a separate name before creating the media_assets-based relation.
DO $$
BEGIN
  IF to_regclass('public.feed_post_media') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'feed_post_media'
         AND column_name = 'object_path'
     )
  THEN
    ALTER TABLE public.feed_post_media RENAME TO feed_post_media_legacy;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS feed_post_media (
  id BIGSERIAL PRIMARY KEY,
  post_id UUID NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media_assets(id) ON DELETE RESTRICT,
  position SMALLINT NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 4),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (post_id, media_id),
  UNIQUE (post_id, position)
);

CREATE INDEX IF NOT EXISTS feed_post_media_post_idx
  ON feed_post_media (post_id, position);
