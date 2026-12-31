-- 034_saga_hud_meters.sql
-- Additive column storing per-story live HUD meter values (e.g. cover, press, survival, infamy)
-- separately from character bond affinities_json.
ALTER TABLE story_saga_sessions
  ADD COLUMN IF NOT EXISTS hud_meters_json jsonb NOT NULL DEFAULT '{}'::jsonb;
