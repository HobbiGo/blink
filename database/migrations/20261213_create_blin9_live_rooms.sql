-- BLIN9 creator broadcast rooms. Live media is handled by LiveKit; this table stores discovery and ownership metadata only.
CREATE TABLE IF NOT EXISTS blin9_live_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title VARCHAR(120) NOT NULL,
  room_name VARCHAR(160) NOT NULL UNIQUE,
  status VARCHAR(12) NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'ended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS blin9_live_rooms_status_created_idx
  ON blin9_live_rooms(status, created_at DESC);
CREATE INDEX IF NOT EXISTS blin9_live_rooms_host_idx
  ON blin9_live_rooms(host_id, created_at DESC);
