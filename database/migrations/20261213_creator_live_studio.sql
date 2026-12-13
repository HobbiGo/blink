-- BLIN9 Creator Live Studio engagement schema (Preview migration)
CREATE TABLE IF NOT EXISTS blin9_live_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES blin9_live_rooms(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message varchar(500) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS blin9_live_chat_room_created_idx ON blin9_live_chat_messages(room_id, created_at DESC);

CREATE TABLE IF NOT EXISTS blin9_live_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES blin9_live_rooms(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type varchar(12) NOT NULL CHECK (event_type IN ('like','love','gift')),
  gift_code varchar(24),
  gift_label varchar(40),
  points integer NOT NULL DEFAULT 0 CHECK (points >= 0),
  creator_points integer NOT NULL DEFAULT 0 CHECK (creator_points >= 0),
  platform_points integer NOT NULL DEFAULT 0 CHECK (platform_points >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (event_type IN ('like','love') AND points = 0 AND creator_points = 0 AND platform_points = 0)
    OR
    (event_type = 'gift' AND points > 0 AND creator_points + platform_points = points)
  )
);
CREATE INDEX IF NOT EXISTS blin9_live_events_room_created_idx ON blin9_live_events(room_id, created_at DESC);
CREATE INDEX IF NOT EXISTS blin9_live_events_room_type_idx ON blin9_live_events(room_id, event_type, created_at DESC);
