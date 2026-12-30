-- Zero-downtime additive migration for v2.3.0 Unified FronTia-Grade AI System Harness:
-- 1. story_saga_sessions (Copy-on-Write Forking tree, Event-Graph progression, World Clock, EXP/Rank, Persona & Memory Note)
-- 2. story_saga_turns (Batched storage: 1 row per turn holding micro-beat frames array + choices — 12x fewer writes)
-- 3. story_media_unlocks (Collectible Media Gallery unlock ledger per user & story)
-- 4. story_frame_clips + story_frame_clip_hearts (Zero-transcode server-derived Interactive Frame-Clip Reels)
-- Every table strictly enforces ENABLE + FORCE ROW LEVEL SECURITY.

-- 1. Saga Sessions (with O(1) Copy-on-Write Forking)
CREATE TABLE IF NOT EXISTS story_saga_sessions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           text NOT NULL,
  story_kind        text NOT NULL CHECK (story_kind IN ('catalog', 'story')),
  story_id          text NOT NULL,
  parent_session_id uuid REFERENCES story_saga_sessions(id) ON DELETE SET NULL,
  fork_frame_index  integer CHECK (fork_frame_index IS NULL OR fork_frame_index >= 1),
  current_node_id   text NOT NULL,
  turns_in_node     integer NOT NULL DEFAULT 0 CHECK (turns_in_node >= 0),
  unlocked_nodes    text[] NOT NULL DEFAULT '{}',
  world_clock_min   integer NOT NULL DEFAULT 974 CHECK (world_clock_min BETWEEN 0 AND 1439),
  day_number        integer NOT NULL DEFAULT 1 CHECK (day_number >= 1),
  exp               integer NOT NULL DEFAULT 0 CHECK (exp >= 0),
  rank_label        text NOT NULL DEFAULT 'D',
  affinities_json   jsonb NOT NULL DEFAULT '{}'::jsonb,
  persona_json      jsonb NOT NULL DEFAULT '{}'::jsonb,
  memory_note       text NOT NULL DEFAULT '' CHECK (char_length(memory_note) <= 1500),
  model_tier        text NOT NULL DEFAULT 'aurora' CHECK (model_tier IN ('spark', 'aurora', 'stella')),
  frame_count       integer NOT NULL DEFAULT 0 CHECK (frame_count >= 0),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS story_saga_sessions_user_story_idx
  ON story_saga_sessions (user_id, story_id, updated_at DESC);

ALTER TABLE story_saga_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE story_saga_sessions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS story_saga_sessions_owner ON story_saga_sessions;
CREATE POLICY story_saga_sessions_owner ON story_saga_sessions
  FOR ALL USING (user_id = current_setting('app.current_user_id', true))
  WITH CHECK (user_id = current_setting('app.current_user_id', true));

-- 2. Batched Turn Log (1 row per turn holds 6-14 resolved micro-beats + choices for Scrubber, Replay, Fork & Clips)
CREATE TABLE IF NOT EXISTS story_saga_turns (
  session_id        uuid NOT NULL REFERENCES story_saga_sessions(id) ON DELETE CASCADE,
  turn_index        integer NOT NULL CHECK (turn_index >= 1),
  user_id           text NOT NULL,
  event_node_id     text NOT NULL,
  start_frame       integer NOT NULL CHECK (start_frame >= 1),
  end_frame         integer NOT NULL CHECK (end_frame >= start_frame),
  player_input      text NOT NULL DEFAULT '' CHECK (char_length(player_input) <= 600),
  beats_json        jsonb NOT NULL DEFAULT '[]'::jsonb,
  choices_json      jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, turn_index)
);

CREATE INDEX IF NOT EXISTS story_saga_turns_frame_range_idx
  ON story_saga_turns (session_id, start_frame, end_frame);

ALTER TABLE story_saga_turns ENABLE ROW LEVEL SECURITY;
ALTER TABLE story_saga_turns FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS story_saga_turns_owner ON story_saga_turns;
CREATE POLICY story_saga_turns_owner ON story_saga_turns
  FOR ALL USING (user_id = current_setting('app.current_user_id', true))
  WITH CHECK (user_id = current_setting('app.current_user_id', true));

-- 3. Collectible Media Unlocks ("มีเดีย X/Y")
CREATE TABLE IF NOT EXISTS story_media_unlocks (
  user_id           text NOT NULL,
  story_id          text NOT NULL,
  asset_id          text NOT NULL,
  category          text NOT NULL CHECK (category IN ('character', 'situation', 'backdrop')),
  unlocked_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, story_id, asset_id)
);

CREATE INDEX IF NOT EXISTS story_media_unlocks_story_idx
  ON story_media_unlocks (user_id, story_id, unlocked_at DESC);

ALTER TABLE story_media_unlocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE story_media_unlocks FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS story_media_unlocks_owner ON story_media_unlocks;
CREATE POLICY story_media_unlocks_owner ON story_media_unlocks
  FOR ALL USING (user_id = current_setting('app.current_user_id', true))
  WITH CHECK (user_id = current_setting('app.current_user_id', true));

-- 4. Zero-Transcode Interactive Frame-Clip Reels (4-60 server-derived frames)
CREATE TABLE IF NOT EXISTS story_frame_clips (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id         text NOT NULL,
  creator_id        uuid REFERENCES creators(id) ON DELETE SET NULL,
  story_kind        text NOT NULL CHECK (story_kind IN ('catalog', 'story')),
  story_id          text NOT NULL,
  title             text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 60),
  caption           text NOT NULL DEFAULT '' CHECK (char_length(caption) <= 500),
  frames_snapshot   jsonb NOT NULL,
  cover_frame_index integer NOT NULL DEFAULT 0 CHECK (cover_frame_index >= 0),
  is_public         boolean NOT NULL DEFAULT true,
  hearts_count      integer NOT NULL DEFAULT 0 CHECK (hearts_count >= 0),
  views_count       integer NOT NULL DEFAULT 0 CHECK (views_count >= 0),
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS story_frame_clips_public_idx
  ON story_frame_clips (is_public, created_at DESC) WHERE is_public = true;
CREATE INDEX IF NOT EXISTS story_frame_clips_creator_idx
  ON story_frame_clips (creator_id, created_at DESC);
CREATE INDEX IF NOT EXISTS story_frame_clips_story_idx
  ON story_frame_clips (story_id, created_at DESC);

ALTER TABLE story_frame_clips ENABLE ROW LEVEL SECURITY;
ALTER TABLE story_frame_clips FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS story_frame_clips_read ON story_frame_clips;
CREATE POLICY story_frame_clips_read ON story_frame_clips FOR SELECT USING (
  is_public = true OR author_id = current_setting('app.current_user_id', true)
);
DROP POLICY IF EXISTS story_frame_clips_write ON story_frame_clips;
CREATE POLICY story_frame_clips_write ON story_frame_clips
  FOR ALL USING (author_id = current_setting('app.current_user_id', true))
  WITH CHECK (author_id = current_setting('app.current_user_id', true));

-- 5. Clip Hearts Ledger
CREATE TABLE IF NOT EXISTS story_frame_clip_hearts (
  clip_id           uuid NOT NULL REFERENCES story_frame_clips(id) ON DELETE CASCADE,
  user_id           text NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (clip_id, user_id)
);

ALTER TABLE story_frame_clip_hearts ENABLE ROW LEVEL SECURITY;
ALTER TABLE story_frame_clip_hearts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS story_frame_clip_hearts_read ON story_frame_clip_hearts;
CREATE POLICY story_frame_clip_hearts_read ON story_frame_clip_hearts FOR SELECT USING (true);
DROP POLICY IF EXISTS story_frame_clip_hearts_write ON story_frame_clip_hearts;
CREATE POLICY story_frame_clip_hearts_write ON story_frame_clip_hearts
  FOR ALL USING (user_id = current_setting('app.current_user_id', true))
  WITH CHECK (user_id = current_setting('app.current_user_id', true));
