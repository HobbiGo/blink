-- BLINK Chat: direct and group conversations, messages, reactions, blocks and reports.
CREATE TABLE IF NOT EXISTS blink_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_type VARCHAR(16) NOT NULL
    CHECK (conversation_type IN ('direct', 'group', 'company')),
  title VARCHAR(160),
  direct_key VARCHAR(80),
  company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_message_at TIMESTAMPTZ,
  CONSTRAINT blink_conversations_direct_key_shape CHECK (
    (conversation_type = 'direct' AND direct_key IS NOT NULL)
    OR
    (conversation_type <> 'direct' AND direct_key IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS blink_conversations_direct_key_unique
  ON blink_conversations (direct_key)
  WHERE conversation_type = 'direct';

CREATE INDEX IF NOT EXISTS blink_conversations_recent_idx
  ON blink_conversations (last_message_at DESC NULLS LAST, updated_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS blink_conversations_company_unique
  ON blink_conversations (company_id)
  WHERE conversation_type = 'company' AND company_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS blink_conversation_members (
  conversation_id UUID NOT NULL REFERENCES blink_conversations(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(16) NOT NULL DEFAULT 'member'
    CHECK (role IN ('owner', 'admin', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_read_at TIMESTAMPTZ,
  muted_at TIMESTAMPTZ,
  PRIMARY KEY (conversation_id, user_id)
);

CREATE INDEX IF NOT EXISTS blink_conversation_members_user_idx
  ON blink_conversation_members (user_id, joined_at DESC);

CREATE TABLE IF NOT EXISTS blink_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES blink_conversations(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 5000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  edited_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS blink_messages_conversation_created_idx
  ON blink_messages (conversation_id, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS blink_message_reactions (
  message_id UUID NOT NULL REFERENCES blink_messages(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reaction VARCHAR(16) NOT NULL
    CHECK (reaction IN ('like', 'love', 'laugh', 'wow', 'sad', 'celebrate')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (message_id, user_id)
);

CREATE INDEX IF NOT EXISTS blink_message_reactions_message_idx
  ON blink_message_reactions (message_id);

CREATE TABLE IF NOT EXISTS blink_conversation_blocks (
  blocker_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_user_id, blocked_user_id),
  CONSTRAINT blink_conversation_blocks_distinct_users CHECK (blocker_user_id <> blocked_user_id)
);

CREATE TABLE IF NOT EXISTS blink_message_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES blink_messages(id) ON DELETE CASCADE,
  reporter_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason VARCHAR(32) NOT NULL
    CHECK (reason IN ('spam', 'harassment', 'illegal', 'other')),
  details VARCHAR(1000),
  status VARCHAR(16) NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT blink_message_report_unique UNIQUE (message_id, reporter_user_id)
);

CREATE INDEX IF NOT EXISTS blink_message_reports_status_idx
  ON blink_message_reports (status, created_at DESC);
