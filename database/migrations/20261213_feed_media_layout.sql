-- Feed attachment layout preferences for BLIN9 multimedia posts (Preview).
ALTER TABLE public.feed_posts
  ADD COLUMN IF NOT EXISTS media_layout varchar(12) NOT NULL DEFAULT 'auto'
  CHECK (media_layout IN ('auto', 'single', 'split'));
