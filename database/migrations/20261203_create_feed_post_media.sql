-- Attach uploaded R2 assets to published BLINK Feed posts.
CREATE TABLE IF NOT EXISTS feed_post_media (
  id BIGSERIAL PRIMARY KEY,
  post_id BIGINT NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media_assets(id) ON DELETE RESTRICT,
  position SMALLINT NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 4),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (post_id, media_id),
  UNIQUE (post_id, position)
);

CREATE INDEX IF NOT EXISTS feed_post_media_post_idx
  ON feed_post_media (post_id, position);
