-- BLIN9 Feed visibility: public posts are discoverable; private posts are owner-only.
-- Existing posts keep their existing destinations; the default only adds the visibility attribute.
ALTER TABLE feed_posts
  ADD COLUMN IF NOT EXISTS visibility VARCHAR(10) NOT NULL DEFAULT 'public';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'feed_posts_visibility_check'
      AND conrelid = 'feed_posts'::regclass
  ) THEN
    ALTER TABLE feed_posts
      ADD CONSTRAINT feed_posts_visibility_check
      CHECK (visibility IN ('public', 'private'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS feed_posts_visibility_published_idx
  ON feed_posts (visibility, published_at DESC NULLS LAST, created_at DESC)
  WHERE status = 'published' AND moderation_status = 'approved';
