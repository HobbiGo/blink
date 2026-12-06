-- BLIN9 Circle moderator permissions and Hub project lifecycle alignment.
-- Safe to apply after the Circle/Hub foundation migration.
ALTER TABLE blink_hub_projects
  DROP CONSTRAINT IF EXISTS blink_hub_projects_status_check;

ALTER TABLE blink_hub_projects
  ADD CONSTRAINT blink_hub_projects_status_check
  CHECK (status IN ('active','on_hold','completed','archived'));

CREATE INDEX IF NOT EXISTS blink_circle_members_moderation_idx
  ON blink_circle_members(circle_id,status,role);
