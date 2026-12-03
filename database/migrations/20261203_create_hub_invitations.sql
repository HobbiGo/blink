-- BLINK Hub invitations. Invitations are addressed to a BLINK user account,
-- independent of the invitee's currently active personal/company account.
CREATE TABLE IF NOT EXISTS blink_hub_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hub_id UUID NOT NULL REFERENCES blink_hubs(id) ON DELETE CASCADE,
  inviter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invitee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMPTZ,
  CONSTRAINT blink_hub_invitation_distinct_users CHECK (inviter_id <> invitee_id),
  CONSTRAINT blink_hub_invitation_unique_invitee UNIQUE (hub_id, invitee_id)
);

CREATE INDEX IF NOT EXISTS blink_hub_invitations_incoming_idx
  ON blink_hub_invitations (invitee_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS blink_hub_invitations_outgoing_idx
  ON blink_hub_invitations (inviter_id, status, created_at DESC);
