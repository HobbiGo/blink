-- Add an explicit, user-triggered silence-removal job for Creator videos (Preview).
ALTER TABLE public.media_processing_jobs
  DROP CONSTRAINT IF EXISTS media_processing_jobs_job_type_check;

ALTER TABLE public.media_processing_jobs
  ADD CONSTRAINT media_processing_jobs_job_type_check
  CHECK (job_type IN ('probe', 'thumbnail', 'transcode', 'moderation_scan', 'audio-normalize', 'transcribe', 'auto-cut'));
