-- BLIN9 shared Media Engine foundation (Preview only).
-- Additive schema: does not alter existing media objects or published Feed posts.
-- Apply only after the existing media_assets and users tables are present.

CREATE TABLE IF NOT EXISTS public.media_upload_intents (
  id uuid PRIMARY KEY,
  user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  category varchar(24) NOT NULL
    CHECK (category IN ('feed', 'product', 'company', 'avatar', 'ad', 'meet')),
  object_key text NOT NULL UNIQUE,
  original_filename varchar(255) NOT NULL,
  mime_type varchar(100) NOT NULL,
  expected_size_bytes bigint NOT NULL CHECK (expected_size_bytes > 0),
  status varchar(16) NOT NULL DEFAULT 'issued'
    CHECK (status IN ('issued', 'completed', 'expired', 'failed')),
  media_id uuid UNIQUE REFERENCES public.media_assets(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status = 'completed' AND media_id IS NOT NULL AND completed_at IS NOT NULL)
    OR status <> 'completed'
  )
);

CREATE INDEX IF NOT EXISTS media_upload_intents_user_created_idx
  ON public.media_upload_intents (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS media_upload_intents_expiry_idx
  ON public.media_upload_intents (expires_at)
  WHERE status = 'issued';

CREATE TABLE IF NOT EXISTS public.media_asset_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id uuid NOT NULL REFERENCES public.media_assets(id) ON DELETE CASCADE,
  variant_key varchar(40) NOT NULL,
  object_key text NOT NULL UNIQUE,
  mime_type varchar(100) NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  width integer CHECK (width IS NULL OR width > 0),
  height integer CHECK (height IS NULL OR height > 0),
  duration_ms bigint CHECK (duration_ms IS NULL OR duration_ms >= 0),
  status varchar(16) NOT NULL DEFAULT 'ready'
    CHECK (status IN ('pending', 'processing', 'ready', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (media_id, variant_key)
);

CREATE INDEX IF NOT EXISTS media_asset_variants_ready_idx
  ON public.media_asset_variants (media_id, status);

CREATE TABLE IF NOT EXISTS public.media_processing_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id uuid NOT NULL REFERENCES public.media_assets(id) ON DELETE CASCADE,
  job_type varchar(32) NOT NULL
    CHECK (job_type IN ('probe', 'thumbnail', 'transcode', 'moderation_scan')),
  status varchar(16) NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'processing', 'succeeded', 'failed')),
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts smallint NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
  available_at timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (media_id, job_type)
);

CREATE INDEX IF NOT EXISTS media_processing_jobs_claim_idx
  ON public.media_processing_jobs (status, available_at, created_at)
  WHERE status IN ('queued', 'failed');

CREATE TABLE IF NOT EXISTS public.creator_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title varchar(200) NOT NULL DEFAULT 'Untitled project',
  project_type varchar(16) NOT NULL
    CHECK (project_type IN ('short', 'long', 'multimedia', 'live')),
  status varchar(16) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'ready', 'published', 'archived')),
  project_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  cover_media_id uuid REFERENCES public.media_assets(id) ON DELETE SET NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  autosaved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS creator_projects_owner_updated_idx
  ON public.creator_projects (owner_id, updated_at DESC)
  WHERE status <> 'archived';

CREATE TABLE IF NOT EXISTS public.creator_project_media (
  project_id uuid NOT NULL REFERENCES public.creator_projects(id) ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES public.media_assets(id) ON DELETE RESTRICT,
  role varchar(20) NOT NULL DEFAULT 'attachment'
    CHECK (role IN ('source', 'cover', 'audio', 'attachment', 'thumbnail')),
  position smallint NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, media_id, role)
);

CREATE INDEX IF NOT EXISTS creator_project_media_media_idx
  ON public.creator_project_media (media_id);

-- RLS is not used by this server-only Neon/Postgres application layer.
-- Every API touching these tables must authenticate and enforce owner_id/user_id.

-- Stable keyset pagination for the published Feed.
CREATE INDEX IF NOT EXISTS feed_posts_cursor_idx
  ON public.feed_posts (
    (COALESCE(published_at, created_at)) DESC,
    created_at DESC,
    id DESC
  )
  WHERE status = 'published' AND moderation_status = 'approved';
