-- Allow creators to attach a licensed or personally owned soundtrack to a Feed post.
-- Additive schema change; apply to the Preview database before enabling audio uploads.

DO $$
DECLARE constraint_row RECORD;
BEGIN
  FOR constraint_row IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.media_assets'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%media_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.media_assets DROP CONSTRAINT %I', constraint_row.conname);
  END LOOP;
END $$;

ALTER TABLE public.media_assets
  ADD CONSTRAINT media_assets_media_type_check
  CHECK (media_type IN ('image', 'video', 'audio', 'document'));
