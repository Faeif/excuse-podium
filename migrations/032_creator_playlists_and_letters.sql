-- Zero-downtime additive migration for v2.2.0 Khui-Grade Creator Profile, Auto-Handle & Fan Mail:
-- 1. handle_is_auto + home_layout on creators
-- 2. creator_handle_holds (30-day anti-impersonation & old-handle redirect table)
-- 3. creator_letters (fan-mail "Send a letter" inbox with optional public reply)
-- 4. creator_playlists + creator_playlist_items (3-collage story playlists)
-- Every new table enforces ENABLE + FORCE ROW LEVEL SECURITY.

ALTER TABLE creators
  ADD COLUMN IF NOT EXISTS handle_is_auto boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS home_layout jsonb NOT NULL DEFAULT '{"showLetters":true,"showPosts":true,"showPopular":true,"showPinned":true}'::jsonb;

-- 2. 30-day old-handle reservation & canonical redirect table
CREATE TABLE IF NOT EXISTS creator_handle_holds (
  handle text PRIMARY KEY,
  creator_id uuid NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS creator_handle_holds_creator_idx
  ON creator_handle_holds (creator_id, expires_at DESC);

ALTER TABLE creator_handle_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_handle_holds FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS creator_handle_holds_read ON creator_handle_holds;
CREATE POLICY creator_handle_holds_read ON creator_handle_holds FOR SELECT USING (true);
DROP POLICY IF EXISTS creator_handle_holds_write ON creator_handle_holds;
CREATE POLICY creator_handle_holds_write ON creator_handle_holds
  FOR ALL USING (user_id = current_setting('app.current_user_id', true));

-- 3. Fan-mail letters ("Send a letter to @handle")
CREATE TABLE IF NOT EXISTS creator_letters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  recipient_user_id text NOT NULL,
  sender_user_id text NOT NULL,
  sender_name text NOT NULL CHECK (char_length(sender_name) BETWEEN 1 AND 48),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 400),
  reply_body text CHECK (reply_body IS NULL OR char_length(reply_body) BETWEEN 1 AND 400),
  replied_at timestamptz,
  is_public boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS creator_letters_creator_idx
  ON creator_letters (creator_id, created_at DESC);

ALTER TABLE creator_letters ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_letters FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS creator_letters_read ON creator_letters;
CREATE POLICY creator_letters_read ON creator_letters FOR SELECT USING (
  is_public = true
  OR recipient_user_id = current_setting('app.current_user_id', true)
  OR sender_user_id = current_setting('app.current_user_id', true)
);
DROP POLICY IF EXISTS creator_letters_insert ON creator_letters;
CREATE POLICY creator_letters_insert ON creator_letters FOR INSERT WITH CHECK (
  sender_user_id = current_setting('app.current_user_id', true)
);
DROP POLICY IF EXISTS creator_letters_manage ON creator_letters;
CREATE POLICY creator_letters_manage ON creator_letters FOR UPDATE USING (
  recipient_user_id = current_setting('app.current_user_id', true)
);
DROP POLICY IF EXISTS creator_letters_delete ON creator_letters;
CREATE POLICY creator_letters_delete ON creator_letters FOR DELETE USING (
  recipient_user_id = current_setting('app.current_user_id', true)
  OR sender_user_id = current_setting('app.current_user_id', true)
);

-- 4. Creator Story Playlists (3-image bento collage cards)
CREATE TABLE IF NOT EXISTS creator_playlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  owner_user_id text NOT NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 60),
  visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS creator_playlists_creator_idx
  ON creator_playlists (creator_id, created_at DESC);

ALTER TABLE creator_playlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_playlists FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS creator_playlists_read ON creator_playlists;
CREATE POLICY creator_playlists_read ON creator_playlists FOR SELECT USING (
  visibility = 'public'
  OR owner_user_id = current_setting('app.current_user_id', true)
);
DROP POLICY IF EXISTS creator_playlists_write ON creator_playlists;
CREATE POLICY creator_playlists_write ON creator_playlists
  FOR ALL USING (owner_user_id = current_setting('app.current_user_id', true));

CREATE TABLE IF NOT EXISTS creator_playlist_items (
  playlist_id uuid NOT NULL REFERENCES creator_playlists(id) ON DELETE CASCADE,
  owner_user_id text NOT NULL,
  story_kind text NOT NULL CHECK (story_kind IN ('catalog', 'story')),
  story_id text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (playlist_id, story_kind, story_id)
);

CREATE INDEX IF NOT EXISTS creator_playlist_items_order_idx
  ON creator_playlist_items (playlist_id, position ASC, added_at DESC);

ALTER TABLE creator_playlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_playlist_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS creator_playlist_items_read ON creator_playlist_items;
CREATE POLICY creator_playlist_items_read ON creator_playlist_items FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM creator_playlists p
    WHERE p.id = creator_playlist_items.playlist_id
      AND (p.visibility = 'public' OR p.owner_user_id = current_setting('app.current_user_id', true))
  )
);
DROP POLICY IF EXISTS creator_playlist_items_write ON creator_playlist_items;
CREATE POLICY creator_playlist_items_write ON creator_playlist_items
  FOR ALL USING (owner_user_id = current_setting('app.current_user_id', true));
