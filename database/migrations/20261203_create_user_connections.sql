-- BLINK Connect: person-to-person connection requests and accepted connections.
CREATE TABLE IF NOT EXISTS user_connections (
  id BIGSERIAL PRIMARY KEY,
  user_low_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_high_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMPTZ,
  CONSTRAINT user_connections_pair_order CHECK (user_low_id < user_high_id),
  CONSTRAINT user_connections_distinct_users CHECK (requester_id <> recipient_id),
  CONSTRAINT user_connections_pair_matches CHECK (
    user_low_id = LEAST(requester_id, recipient_id)
    AND user_high_id = GREATEST(requester_id, recipient_id)
  ),
  CONSTRAINT user_connections_unique_pair UNIQUE (user_low_id, user_high_id)
);

CREATE INDEX IF NOT EXISTS user_connections_recipient_status_idx
  ON user_connections (recipient_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS user_connections_requester_status_idx
  ON user_connections (requester_id, status, created_at DESC);
