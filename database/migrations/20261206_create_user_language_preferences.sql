-- Account-level language preference for the centralized BLIN9 language center.
CREATE TABLE IF NOT EXISTS blink_user_preferences (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  language_code VARCHAR(12) NOT NULL DEFAULT 'en'
    CHECK (language_code IN ('id', 'en', 'zh-CN', 'ja', 'ko', 'es', 'fr', 'ar', 'fil', 'vi', 'km')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
