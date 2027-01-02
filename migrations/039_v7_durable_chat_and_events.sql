-- 039_v7_durable_chat_and_events.sql
-- 1) Keep Creator Debut Quest active across the full 2026-2027 season (fixes EVENT_CLOSED on 2026 dates).
-- 2) Durable server-side AI Co-Director run checkpoints & rollback snapshots (stateless horizontal scaling).

UPDATE creator_events
SET starts_at = '2026-01-01T00:00:00Z',
    ends_at   = '2027-12-31T23:59:59Z',
    active    = true
WHERE slug = 'creator-debut-quest';

CREATE TABLE IF NOT EXISTS story_chat_runs (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         text NOT NULL,
  story_id        text,
  model           text NOT NULL,
  status          text NOT NULL DEFAULT 'running'
                    CHECK (status IN ('running','done','no-coins','budget','cancelled','failed','too-long','day-full')),
  before_snapshot jsonb,
  latest_story    jsonb,
  coins_spent     integer NOT NULL DEFAULT 0,
  rounds          integer NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS story_chat_runs_user_idx
  ON story_chat_runs (user_id, created_at DESC);

ALTER TABLE story_chat_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE story_chat_runs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS story_chat_runs_owner ON story_chat_runs;
CREATE POLICY story_chat_runs_owner ON story_chat_runs
  USING (user_id = current_setting('app.current_user_id', true))
  WITH CHECK (user_id = current_setting('app.current_user_id', true));
