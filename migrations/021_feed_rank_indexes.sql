-- Covering & composite B-tree indexes so community feed and weekly prompt ranking run as O(log N)
-- Index-Only Scans without heap fetches as story_plays and story_hearts grow.
CREATE INDEX IF NOT EXISTS story_plays_slug_rank
  ON story_plays (slug, started_at DESC)
  INCLUDE (ending, updated_at);

CREATE INDEX IF NOT EXISTS story_hearts_slug_created
  ON story_hearts (slug, created_at DESC);

CREATE INDEX IF NOT EXISTS created_story_versions_locale_slug_ver
  ON created_story_versions ((story->>'locale'), slug, version);
