-- Extend BLIN9 Preview media processing for audio normalization and optional speech-to-text captions.
-- Apply only to the BLIN9 Neon Preview branch.
ALTER TABLE public.media_processing_jobs
  DROP CONSTRAINT IF EXISTS media_processing_jobs_job_type_check;

ALTER TABLE public.media_processing_jobs
  ADD CONSTRAINT media_processing_jobs_job_type_check
  CHECK (job_type IN ('probe', 'thumbnail', 'transcode', 'moderation_scan', 'audio-normalize', 'transcribe'));
