-- Preserve the account context for every new Feed engagement.
-- NULL publisher_type is intentionally retained for historical activity whose
-- original account context cannot be reconstructed reliably.
ALTER TABLE feed_likes
  ADD COLUMN IF NOT EXISTS publisher_type VARCHAR(10),
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE SET NULL;

ALTER TABLE feed_comments
  ADD COLUMN IF NOT EXISTS publisher_type VARCHAR(10),
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE SET NULL;

ALTER TABLE feed_shares
  ADD COLUMN IF NOT EXISTS publisher_type VARCHAR(10),
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE SET NULL;

ALTER TABLE feed_reports
  ADD COLUMN IF NOT EXISTS publisher_type VARCHAR(10),
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE SET NULL;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['feed_likes','feed_comments','feed_shares','feed_reports']
  LOOP
    EXECUTE format(
      'ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I',
      t, t || '_publisher_context_check'
    );
    EXECUTE format(
      'ALTER TABLE %I ADD CONSTRAINT %I CHECK (
        (publisher_type IS NULL AND company_id IS NULL)
        OR (publisher_type = ''personal'' AND company_id IS NULL)
        OR (publisher_type = ''company'' AND company_id IS NOT NULL)
      )',
      t, t || '_publisher_context_check'
    );
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS %I ON %I (post_id, created_at DESC)',
      t || '_post_created_idx', t
    );
  END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS feed_likes_company_idx ON feed_likes(company_id) WHERE company_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS feed_comments_company_idx ON feed_comments(company_id) WHERE company_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS feed_shares_company_idx ON feed_shares(company_id) WHERE company_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS feed_reports_company_idx ON feed_reports(company_id) WHERE company_id IS NOT NULL;
