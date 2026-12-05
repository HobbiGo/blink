-- Circle invitations linked to accepted BLIN9 Connect relationships.
CREATE TABLE IF NOT EXISTS blink_circle_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id UUID NOT NULL REFERENCES blink_circles(id) ON DELETE CASCADE,
  inviter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invitee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','accepted','declined','cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMPTZ,
  CONSTRAINT blink_circle_invitation_unique UNIQUE(circle_id, invitee_id)
);
CREATE INDEX IF NOT EXISTS blink_circle_invitations_invitee_status_idx
  ON blink_circle_invitations(invitee_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS blink_circle_invitations_circle_status_idx
  ON blink_circle_invitations(circle_id,status,created_at DESC);
