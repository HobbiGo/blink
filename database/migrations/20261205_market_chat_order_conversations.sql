-- Link a dedicated BLIN9 Chat conversation to each Market purchase order.
ALTER TABLE blink_conversations
  ADD COLUMN IF NOT EXISTS purchase_order_id UUID
  REFERENCES blink_purchase_orders(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS blink_conversations_purchase_order_unique
  ON blink_conversations(purchase_order_id)
  WHERE purchase_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS blink_conversations_order_lookup
  ON blink_conversations(purchase_order_id)
  WHERE purchase_order_id IS NOT NULL;
