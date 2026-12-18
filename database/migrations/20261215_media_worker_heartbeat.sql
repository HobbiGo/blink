-- Operational heartbeat for the Preview-only BLIN9 media queue consumer.
-- The application readiness endpoint uses this row to distinguish a committed
-- worker deployment from a queue table that is merely present.
CREATE TABLE IF NOT EXISTS public.media_worker_heartbeats (
  worker_id varchar(120) PRIMARY KEY,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  active_job_id uuid REFERENCES public.media_processing_jobs(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS media_worker_heartbeats_last_seen_idx
  ON public.media_worker_heartbeats(last_seen_at DESC);
