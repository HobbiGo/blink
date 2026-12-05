-- BLIN9 Meet room text messages.
CREATE TABLE IF NOT EXISTS blink_meet_messages (
  id BIGSERIAL PRIMARY KEY,
  meeting_id UUID NOT NULL REFERENCES blink_meetings(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message_text VARCHAR(2000) NOT NULL CHECK (length(trim(message_text)) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS blink_meet_messages_room_idx
  ON blink_meet_messages(meeting_id, id);
