CREATE TABLE IF NOT EXISTS matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL,
  stage_id TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'party' CHECK (mode IN ('party', 'solo', 'online')),
  host_user_id TEXT,
  winner_player_id TEXT,
  winner_name TEXT NOT NULL,
  winner_score NUMERIC(4,2) NOT NULL CHECK (winner_score >= 0 AND winner_score <= 10),
  player_count INTEGER NOT NULL CHECK (player_count >= 1 AND player_count <= 500),
  estimated_cost_usd NUMERIC(10,4) NOT NULL DEFAULT 0 CHECK (estimated_cost_usd >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS matches_host_created_idx
  ON matches (host_user_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS matches_room_created_idx
  ON matches (room_code, created_at DESC);

CREATE TABLE IF NOT EXISTS match_players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('host', 'defendant', 'jury', 'bot')),
  seat INTEGER,
  final_score NUMERIC(5,2) NOT NULL DEFAULT 0,
  rank INTEGER CHECK (rank IS NULL OR rank >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, player_id)
);

CREATE INDEX IF NOT EXISTS match_players_match_rank_idx
  ON match_players (match_id, rank ASC, final_score DESC);

CREATE TABLE IF NOT EXISTS ending_unlocks (
  user_id TEXT NOT NULL,
  stage_id TEXT NOT NULL,
  ending_key TEXT NOT NULL,
  match_id UUID REFERENCES matches(id) ON DELETE SET NULL,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, stage_id, ending_key)
);

CREATE INDEX IF NOT EXISTS ending_unlocks_user_unlocked_idx
  ON ending_unlocks (user_id, unlocked_at DESC);
