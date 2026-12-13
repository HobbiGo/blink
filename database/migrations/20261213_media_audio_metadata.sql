-- Store whether probed media contains an audio stream for safe Creator tool gating.
ALTER TABLE public.media_assets
  ADD COLUMN IF NOT EXISTS has_audio boolean;
