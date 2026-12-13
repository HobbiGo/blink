-- BLIN9 social Feed alignment for the Preview database.
-- Additive and data-preserving: legacy media metadata is retained under a legacy table name.

ALTER TABLE public.feed_posts
  ADD COLUMN IF NOT EXISTS visibility varchar(10) NOT NULL DEFAULT 'public';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'feed_posts_visibility_check'
      AND conrelid = 'public.feed_posts'::regclass
  ) THEN
    ALTER TABLE public.feed_posts
      ADD CONSTRAINT feed_posts_visibility_check
      CHECK (visibility IN ('public', 'private'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS feed_posts_visibility_published_idx
  ON public.feed_posts (visibility, published_at DESC NULLS LAST, created_at DESC)
  WHERE status = 'published' AND moderation_status = 'approved';

CREATE TABLE IF NOT EXISTS public.media_assets (
  id uuid PRIMARY KEY,
  user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  category varchar(24) NOT NULL
    CHECK (category IN ('feed', 'product', 'company', 'avatar', 'ad', 'meet')),
  object_key text NOT NULL UNIQUE,
  public_url text NOT NULL,
  original_filename varchar(255) NOT NULL,
  mime_type varchar(100) NOT NULL,
  media_type varchar(10) NOT NULL CHECK (media_type IN ('image', 'video', 'document')),
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS media_assets_user_created_idx
  ON public.media_assets (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS media_assets_category_created_idx
  ON public.media_assets (category, created_at DESC);

DO $$
BEGIN
  IF to_regclass('public.feed_post_media') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'feed_post_media'
         AND column_name = 'media_id'
     )
     AND to_regclass('public.feed_post_media_legacy') IS NULL
  THEN
    ALTER TABLE public.feed_post_media RENAME TO feed_post_media_legacy;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.feed_post_media (
  id bigserial PRIMARY KEY,
  post_id uuid NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES public.media_assets(id) ON DELETE RESTRICT,
  position smallint NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 4),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, media_id),
  UNIQUE (post_id, position)
);
CREATE INDEX IF NOT EXISTS feed_post_media_post_idx
  ON public.feed_post_media (post_id, position);

CREATE TABLE IF NOT EXISTS public.blink_user_preferences (
  user_id integer PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  language_code varchar(12) NOT NULL DEFAULT 'en'
    CHECK (language_code IN ('id', 'en', 'zh-CN', 'ja', 'ko', 'es', 'fr', 'ar', 'fil', 'vi', 'km')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
