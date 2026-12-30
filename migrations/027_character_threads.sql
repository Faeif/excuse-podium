-- Persistent per-user character inbox threads supporting direct Add-Friend chats and soft-delete without touching story_progress trophies.

CREATE TABLE IF NOT EXISTS character_threads (
  user_id text NOT NULL,
  story text NOT NULL,
  character_id text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  hidden_at timestamptz,
  PRIMARY KEY (user_id, story)
);

CREATE INDEX IF NOT EXISTS character_threads_active
  ON character_threads(user_id, started_at DESC)
  WHERE hidden_at IS NULL;

ALTER TABLE character_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE character_threads FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS own_character_threads ON character_threads;
CREATE POLICY own_character_threads ON character_threads
  USING (user_id = current_setting('app.current_user_id', true));
