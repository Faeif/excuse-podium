-- Persistent per-character memories and pinned messages for the 3-column Character Inbox.

CREATE TABLE IF NOT EXISTS character_memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  story text NOT NULL,
  character_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('memory', 'pin')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS character_memories_thread
  ON character_memories(user_id, story, created_at DESC);

ALTER TABLE character_memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE character_memories FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS own_character_memories ON character_memories;
CREATE POLICY own_character_memories ON character_memories
  USING (user_id = current_setting('app.current_user_id', true));
