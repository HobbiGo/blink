-- Company identity media fields backed by Cloudflare R2.
ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS logo_url TEXT;
