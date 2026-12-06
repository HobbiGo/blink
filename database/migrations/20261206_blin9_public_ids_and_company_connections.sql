-- BLIN9 public identities and company connection requests.
-- Additive migration: existing account/profile data is preserved.

ALTER TABLE public.personal_profiles
  ADD COLUMN IF NOT EXISTS public_id text
  DEFAULT ('BLIN9-P-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)));

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS public_id text
  DEFAULT ('BLIN9-C-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)));

UPDATE public.personal_profiles
SET public_id = 'BLIN9-P-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
WHERE public_id IS NULL;

UPDATE public.companies
SET public_id = 'BLIN9-C-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
WHERE public_id IS NULL;

ALTER TABLE public.personal_profiles
  ALTER COLUMN public_id SET NOT NULL;

ALTER TABLE public.companies
  ALTER COLUMN public_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS personal_profiles_public_id_key
  ON public.personal_profiles(public_id);

CREATE UNIQUE INDEX IF NOT EXISTS companies_public_id_key
  ON public.companies(public_id);

CREATE TABLE IF NOT EXISTS public.company_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  requester_user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status varchar NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz NULL,
  UNIQUE (company_id, requester_user_id),
  CHECK (requester_user_id > 0)
);

CREATE INDEX IF NOT EXISTS company_connections_company_status_idx
  ON public.company_connections(company_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS company_connections_requester_status_idx
  ON public.company_connections(requester_user_id, status, created_at DESC);
