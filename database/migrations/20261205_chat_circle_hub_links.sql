-- Link shared Chat rooms to their Circle or Hub so membership stays enforceable.
ALTER TABLE blink_conversations
  ADD COLUMN IF NOT EXISTS circle_id UUID REFERENCES blink_circles(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS hub_id UUID REFERENCES blink_hubs(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS blink_conversations_circle_id_unique
  ON blink_conversations(circle_id) WHERE circle_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS blink_conversations_hub_id_unique
  ON blink_conversations(hub_id) WHERE hub_id IS NOT NULL;

ALTER TABLE blink_conversations
  ADD CONSTRAINT blink_conversations_circle_hub_exclusive
  CHECK (circle_id IS NULL OR hub_id IS NULL);
