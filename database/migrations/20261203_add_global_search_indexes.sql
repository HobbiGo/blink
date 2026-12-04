-- Trigram indexes support permission-aware substring search without broad table scans.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS personal_profiles_username_trgm_idx
  ON personal_profiles USING GIN (username gin_trgm_ops);
CREATE INDEX IF NOT EXISTS personal_profiles_full_name_trgm_idx
  ON personal_profiles USING GIN (full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS personal_profiles_headline_trgm_idx
  ON personal_profiles USING GIN (headline gin_trgm_ops);

CREATE INDEX IF NOT EXISTS companies_name_trgm_idx
  ON companies USING GIN (company_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS companies_description_trgm_idx
  ON companies USING GIN (description gin_trgm_ops);
CREATE INDEX IF NOT EXISTS companies_industry_trgm_idx
  ON companies USING GIN (industry gin_trgm_ops);

CREATE INDEX IF NOT EXISTS blink_products_name_trgm_idx
  ON blink_products USING GIN (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS blink_products_description_trgm_idx
  ON blink_products USING GIN (description gin_trgm_ops);
CREATE INDEX IF NOT EXISTS blink_products_category_trgm_idx
  ON blink_products USING GIN (category gin_trgm_ops);

CREATE INDEX IF NOT EXISTS feed_posts_title_trgm_idx
  ON feed_posts USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS feed_posts_content_trgm_idx
  ON feed_posts USING GIN (content gin_trgm_ops);

CREATE INDEX IF NOT EXISTS blink_circles_name_trgm_idx
  ON blink_circles USING GIN (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS blink_circles_description_trgm_idx
  ON blink_circles USING GIN (description gin_trgm_ops);

CREATE INDEX IF NOT EXISTS blink_hub_projects_name_trgm_idx
  ON blink_hub_projects USING GIN (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS blink_hub_projects_description_trgm_idx
  ON blink_hub_projects USING GIN (description gin_trgm_ops);
