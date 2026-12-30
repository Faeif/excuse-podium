-- Zero-downtime additive migration for 4-Tier Hybrid Memory Engine and separated DM / Group Scene channels.
-- Existing tables already enforce ENABLE + FORCE ROW LEVEL SECURITY (migrations 020, 027, 028).

-- 1. Separate DM and Scene message streams + multi-character & Director speakers.
-- Keeps existing `sender IN ('character', 'player')` check untouched so older pods stay compatible during rollout.
ALTER TABLE character_messages
  ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'dm' CHECK (channel IN ('dm', 'scene')),
  ADD COLUMN IF NOT EXISTS speaker_id text,
  ADD COLUMN IF NOT EXISTS speaker_kind text NOT NULL DEFAULT 'character' CHECK (speaker_kind IN ('player', 'character', 'director'));

CREATE INDEX IF NOT EXISTS character_messages_channel_idx
  ON character_messages (user_id, story, channel, created_at ASC, id ASC);

-- 2. Rolling thread summary + editable player persona ("Who are you in this story?").
ALTER TABLE character_threads
  ADD COLUMN IF NOT EXISTS summary text,
  ADD COLUMN IF NOT EXISTS summary_msg_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS player_persona text;

-- 3. 4-Tier Hybrid Memory metadata: kind taxonomy, importance (1..5), private/shared visibility,
--    access reinforcement counters, and Mem0-style conflict superseding.
ALTER TABLE character_memories
  DROP CONSTRAINT IF EXISTS character_memories_kind_check;

ALTER TABLE character_memories
  ADD CONSTRAINT character_memories_kind_check
  CHECK (kind IN ('memory', 'pin', 'semantic', 'episodic', 'auto'));

ALTER TABLE character_memories
  ADD COLUMN IF NOT EXISTS importance smallint NOT NULL DEFAULT 3 CHECK (importance BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'shared')),
  ADD COLUMN IF NOT EXISTS access_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_accessed_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS superseded_by uuid REFERENCES character_memories(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS character_memories_active_rank_idx
  ON character_memories (user_id, story, visibility, last_accessed_at DESC)
  WHERE superseded_by IS NULL;
