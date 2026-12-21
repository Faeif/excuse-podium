CREATE TABLE IF NOT EXISTS matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT UNIQUE,
  room_code TEXT NOT NULL CHECK (char_length(trim(room_code)) BETWEEN 4 AND 8),
  stage_id TEXT NOT NULL CHECK (char_length(trim(stage_id)) BETWEEN 1 AND 64),
  mode TEXT NOT NULL DEFAULT 'party' CHECK (mode IN ('party', 'solo', 'online')),
  host_user_id TEXT CHECK (host_user_id IS NULL OR char_length(trim(host_user_id)) > 0),
  winner_player_id TEXT,
  winner_name TEXT NOT NULL CHECK (char_length(trim(winner_name)) BETWEEN 1 AND 32),
  winner_score INTEGER NOT NULL CHECK (winner_score >= 0 AND winner_score <= 1000),
  player_count INTEGER NOT NULL CHECK (player_count >= 1 AND player_count <= 500),
  estimated_cost_usd NUMERIC(10,4) NOT NULL DEFAULT 0 CHECK (estimated_cost_usd >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS matches_host_created_idx
  ON matches (host_user_id, created_at DESC, id DESC)
  WHERE host_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS matches_room_created_idx
  ON matches (room_code, created_at DESC);

CREATE TABLE IF NOT EXISTS match_players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL CHECK (char_length(trim(player_id)) > 0),
  display_name TEXT NOT NULL CHECK (char_length(trim(display_name)) > 0),
  role TEXT NOT NULL CHECK (role IN ('host', 'defendant', 'jury', 'bot')),
  seat INTEGER CHECK (seat IS NULL OR (seat >= 0 AND seat <= 64)),
  final_score INTEGER NOT NULL DEFAULT 0 CHECK (final_score >= 0 AND final_score <= 1000),
  rank INTEGER CHECK (rank IS NULL OR rank >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, player_id)
);

CREATE INDEX IF NOT EXISTS match_players_match_rank_idx
  ON match_players (match_id, rank ASC NULLS LAST, final_score DESC);

CREATE TABLE IF NOT EXISTS ending_unlocks (
  user_id TEXT NOT NULL CHECK (char_length(trim(user_id)) > 0),
  stage_id TEXT NOT NULL CHECK (char_length(trim(stage_id)) BETWEEN 1 AND 64),
  ending_key TEXT NOT NULL CHECK (char_length(trim(ending_key)) > 0),
  match_id UUID REFERENCES matches(id) ON DELETE SET NULL,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, stage_id, ending_key)
);

CREATE INDEX IF NOT EXISTS ending_unlocks_user_unlocked_idx
  ON ending_unlocks (user_id, unlocked_at DESC);

CREATE INDEX IF NOT EXISTS ending_unlocks_match_id_idx
  ON ending_unlocks (match_id)
  WHERE match_id IS NOT NULL;
