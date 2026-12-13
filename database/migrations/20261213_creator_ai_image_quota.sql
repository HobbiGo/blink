-- Per-user daily quota for the optional Creator AI Selfie tool (Preview).
CREATE TABLE IF NOT EXISTS public.blin9_ai_image_usage_daily (
  user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  usage_date date NOT NULL DEFAULT CURRENT_DATE,
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, usage_date)
);
