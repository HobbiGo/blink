-- BLIN9 Meet private file sharing and presentation state.
-- Apply on the Preview database only after the existing media and Meet migrations.
ALTER TABLE media_assets DROP CONSTRAINT IF EXISTS media_assets_category_check;
ALTER TABLE media_assets ADD CONSTRAINT media_assets_category_check
  CHECK (category IN ('feed','product','company','avatar','ad','meet'));
ALTER TABLE media_assets DROP CONSTRAINT IF EXISTS media_assets_media_type_check;
ALTER TABLE media_assets ADD CONSTRAINT media_assets_media_type_check
  CHECK (media_type IN ('image','video','document'));

CREATE TABLE IF NOT EXISTS blink_meet_files (
  meeting_id UUID NOT NULL REFERENCES blink_meetings(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
  added_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (meeting_id, media_id)
);
CREATE INDEX IF NOT EXISTS blink_meet_files_room_idx
  ON blink_meet_files (meeting_id, created_at DESC);
ALTER TABLE blink_meetings
  ADD COLUMN IF NOT EXISTS presentation_media_id UUID REFERENCES media_assets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS presentation_page INTEGER NOT NULL DEFAULT 1 CHECK (presentation_page > 0);
