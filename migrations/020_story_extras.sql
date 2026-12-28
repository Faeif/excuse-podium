-- Trophy keepsakes per ending, weekly writing prompt tag, friend challenges, and character follow-up messages.

ALTER TABLE story_progress
  ADD COLUMN IF NOT EXISTS keepsakes jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE created_stories
  ADD COLUMN IF NOT EXISTS prompt_week text;

CREATE INDEX IF NOT EXISTS created_stories_prompt_week
  ON created_stories(prompt_week, updated_at DESC)
  WHERE prompt_week IS NOT NULL;

-- Shareable friend challenges: one player answers a scene prompt and dares friends to beat it.
CREATE TABLE IF NOT EXISTS story_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id text,
  story_id text NOT NULL,
  version integer,
  locale text NOT NULL CHECK (locale IN ('th', 'en')),
  node_id text NOT NULL,
  story_title text NOT NULL,
  prompt text NOT NULL,
  listener_id text NOT NULL,
  listener_name text NOT NULL,
  listener_portrait text NOT NULL,
  backdrop text NOT NULL,
  challenger_name text NOT NULL,
  challenger_answer text NOT NULL,
  challenger_reply text NOT NULL,
  challenger_believed boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS story_challenges_creator ON story_challenges(creator_id) WHERE creator_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS story_challenge_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES story_challenges(id) ON DELETE CASCADE,
  user_id text,
  responder_name text NOT NULL,
  answer text NOT NULL,
  reply text NOT NULL,
  believed boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS story_challenge_replies_challenge
  ON story_challenge_replies(challenge_id, created_at DESC);

-- Follow-up messages between characters from finished stories and the player.
CREATE TABLE IF NOT EXISTS character_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  story text NOT NULL,
  character_id text NOT NULL,
  sender text NOT NULL CHECK (sender IN ('character', 'player')),
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS character_messages_thread
  ON character_messages(user_id, story, created_at ASC);
ALTER TABLE character_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE character_messages FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS own_character_messages ON character_messages;
CREATE POLICY own_character_messages ON character_messages
  USING (user_id = current_setting('app.current_user_id', true));
