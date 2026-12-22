-- Defense-in-Depth PostgreSQL Row-Level Security (RLS) for Excuse Podium V3
-- Compatible with Neon PgBouncer transaction pooling via transaction-local GUCs:
--   SELECT set_config('app.current_user_id', $1, true)
--   SELECT set_config('app.current_room_code', $1, true)
--   SELECT set_config('app.current_player_id', $1, true)
--   SELECT set_config('app.current_match_id', $1, true)
--
-- Intentionally EXCLUDED from RLS:
--   - Better Auth tables ("user", "session", "account", "verification")
--   - Global catalog table (promo_codes)
--   - Migration tracking table (schema_migrations)

-- Ensure app-owned tables exist when db:migrate runs on a fresh database
CREATE TABLE IF NOT EXISTS wallet_accounts (
  user_id TEXT PRIMARY KEY,
  paid_balance INTEGER NOT NULL DEFAULT 0 CHECK (paid_balance >= 0),
  promo_balance INTEGER NOT NULL DEFAULT 0 CHECK (promo_balance >= 0),
  promo_expires_at TIMESTAMPTZ,
  first_topup_claimed BOOLEAN NOT NULL DEFAULT FALSE,
  last_checkin_date TEXT,
  checkin_streak INTEGER NOT NULL DEFAULT 0,
  pass_active_until TIMESTAMPTZ,
  last_pass_daily_date TEXT,
  lifetime_vip_points INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_vip_points >= 0),
  vip_level INTEGER NOT NULL DEFAULT 0 CHECK (vip_level >= 0 AND vip_level <= 6),
  vip_active_until TIMESTAMPTZ,
  free_voice_clones_remaining INTEGER NOT NULL DEFAULT 0 CHECK (free_voice_clones_remaining >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallet_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES wallet_accounts(user_id) ON DELETE CASCADE,
  delta_paid INTEGER NOT NULL DEFAULT 0,
  delta_promo INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  ref_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS wallet_ledger_user_created_idx
  ON wallet_ledger (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS promo_codes (
  code TEXT PRIMARY KEY,
  coins INTEGER NOT NULL CHECK (coins > 0),
  max_redemptions INTEGER NOT NULL CHECK (max_redemptions > 0),
  redemptions_count INTEGER NOT NULL DEFAULT 0 CHECK (redemptions_count >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS promo_redemptions (
  code TEXT NOT NULL REFERENCES promo_codes(code) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES wallet_accounts(user_id) ON DELETE CASCADE,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (code, user_id)
);

CREATE TABLE IF NOT EXISTS cloned_voices (
  voice_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing'
    CHECK (status IN ('not_computed', 'processing', 'ready', 'failed')),
  error_message TEXT,
  consent_confirmed BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS cloned_voices_user_created_idx
  ON cloned_voices (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS dm_messages (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  player_id TEXT NOT NULL,
  scene_id TEXT NOT NULL,
  target_character_id TEXT NOT NULL,
  sender TEXT NOT NULL CHECK (sender IN ('player', 'npc')),
  text TEXT NOT NULL,
  unlocked_card_title TEXT,
  suspicion_delta INTEGER NOT NULL DEFAULT 0,
  gossip_leak_line TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS dm_messages_lookup_idx
  ON dm_messages (room_code, player_id, scene_id, created_at ASC);

-- 1. User-owned wallet & voice & unlock tables (fail-closed when app.current_user_id is unset/empty)
ALTER TABLE wallet_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallet_accounts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS wallet_accounts_user_isolation ON wallet_accounts;
CREATE POLICY wallet_accounts_user_isolation ON wallet_accounts
  FOR ALL
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), ''))
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), ''));

ALTER TABLE wallet_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallet_ledger FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS wallet_ledger_user_isolation ON wallet_ledger;
CREATE POLICY wallet_ledger_user_isolation ON wallet_ledger
  FOR ALL
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), ''))
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), ''));

ALTER TABLE promo_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE promo_redemptions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS promo_redemptions_user_isolation ON promo_redemptions;
CREATE POLICY promo_redemptions_user_isolation ON promo_redemptions
  FOR ALL
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), ''))
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), ''));

ALTER TABLE cloned_voices ENABLE ROW LEVEL SECURITY;
ALTER TABLE cloned_voices FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS cloned_voices_user_isolation ON cloned_voices;
CREATE POLICY cloned_voices_user_isolation ON cloned_voices
  FOR ALL
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), ''))
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), ''));

ALTER TABLE ending_unlocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE ending_unlocks FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ending_unlocks_user_isolation ON ending_unlocks;
CREATE POLICY ending_unlocks_user_isolation ON ending_unlocks
  FOR ALL
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), ''))
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), ''));

-- 2. Room + Player scoped secret DM history (fail-closed when either GUC is unset/empty)
ALTER TABLE dm_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE dm_messages FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS dm_messages_player_isolation ON dm_messages;
CREATE POLICY dm_messages_player_isolation ON dm_messages
  FOR ALL
  USING (
    room_code = NULLIF(current_setting('app.current_room_code', true), '')
    AND player_id = NULLIF(current_setting('app.current_player_id', true), '')
  )
  WITH CHECK (
    room_code = NULLIF(current_setting('app.current_room_code', true), '')
    AND player_id = NULLIF(current_setting('app.current_player_id', true), '')
  );

-- 3. Match history & player rows (scoped to host user or explicit match context)
ALTER TABLE matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE matches FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS matches_scope_isolation ON matches;
CREATE POLICY matches_scope_isolation ON matches
  FOR ALL
  USING (
    host_user_id = NULLIF(current_setting('app.current_user_id', true), '')
    OR id::text = NULLIF(current_setting('app.current_match_id', true), '')
  )
  WITH CHECK (
    host_user_id = NULLIF(current_setting('app.current_user_id', true), '')
    OR id::text = NULLIF(current_setting('app.current_match_id', true), '')
  );

ALTER TABLE match_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE match_players FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS match_players_scope_isolation ON match_players;
CREATE POLICY match_players_scope_isolation ON match_players
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM matches m WHERE m.id = match_players.match_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM matches m WHERE m.id = match_players.match_id
    )
  );
