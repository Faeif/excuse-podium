-- Global multi-language readiness, story translations cache, and 3-signal billing region lock.

-- 1. Relax legacy 2-locale CHECK on story_challenges so adding zh/vi/ja/ko requires zero DDL locks.
ALTER TABLE story_challenges
  DROP CONSTRAINT IF EXISTS story_challenges_locale_check;
ALTER TABLE story_challenges
  ADD CONSTRAINT story_challenges_locale_check
  CHECK (char_length(locale) BETWEEN 2 AND 12);

-- 2. Account billing region lock (anti-VPN arbitrage for PPP pricing).
ALTER TABLE IF EXISTS wallet_accounts
  ADD COLUMN IF NOT EXISTS billing_country text CHECK (billing_country IS NULL OR billing_country ~ '^[A-Z]{2}$'),
  ADD COLUMN IF NOT EXISTS billing_country_locked_at timestamptz;

-- 3. Immutable per-version story translations (Tier 1 viral, Tier 2 on-demand, or Creator MCP $0 self-translation).
CREATE TABLE IF NOT EXISTS story_translations (
  story_id uuid NOT NULL,
  version integer NOT NULL DEFAULT 1,
  locale text NOT NULL CHECK (char_length(locale) BETWEEN 2 AND 12),
  author_id text NOT NULL,
  title text NOT NULL,
  tagline text NOT NULL DEFAULT '',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  source text NOT NULL DEFAULT 'creator' CHECK (source IN ('creator', 'ai_ondemand', 'ai_viral')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, version, locale)
);

CREATE INDEX IF NOT EXISTS story_translations_locale_published
  ON story_translations (locale, updated_at DESC)
  WHERE status = 'published';

ALTER TABLE story_translations ENABLE ROW LEVEL SECURITY;
ALTER TABLE story_translations FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS story_translations_owner_all ON story_translations;
CREATE POLICY story_translations_owner_all ON story_translations
  USING (status = 'published' OR author_id = current_setting('app.current_user_id', true))
  WITH CHECK (author_id = current_setting('app.current_user_id', true));
