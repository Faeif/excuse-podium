-- Pre-computed story engagement metrics and user taste profiles for O(log N) personalized feeds.
-- Eliminates live CROSS JOIN LATERAL COUNT(*) scans as story volume scales past 10k+.

CREATE TABLE IF NOT EXISTS story_metrics (
  slug text PRIMARY KEY,
  origin_locale text NOT NULL DEFAULT 'th' CHECK (char_length(origin_locale) BETWEEN 2 AND 12),
  origin_country text CHECK (origin_country IS NULL OR origin_country ~ '^[A-Z]{2}$'),
  cultural_scope text NOT NULL DEFAULT 'regional' CHECK (cultural_scope IN ('local', 'regional', 'universal')),
  genre text,
  state text NOT NULL DEFAULT 'listed' CHECK (state IN ('waiting', 'listed', 'refused', 'blocked')),
  adult boolean NOT NULL DEFAULT false,
  plays integer NOT NULL DEFAULT 0 CHECK (plays >= 0),
  turns integer NOT NULL DEFAULT 0 CHECK (turns >= 0),
  completions integer NOT NULL DEFAULT 0 CHECK (completions >= 0),
  hearts integer NOT NULL DEFAULT 0 CHECK (hearts >= 0),
  shares integer NOT NULL DEFAULT 0 CHECK (shares >= 0),
  bounces integer NOT NULL DEFAULT 0 CHECK (bounces >= 0),
  wilson_score double precision NOT NULL DEFAULT 0,
  hot_score double precision NOT NULL DEFAULT 0,
  published_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Pool A: Local Hot Feed (Index-Only Scan partitioned by origin_locale)
CREATE INDEX IF NOT EXISTS story_metrics_local_hot
  ON story_metrics (origin_locale, hot_score DESC, slug DESC)
  WHERE state = 'listed' AND adult = false;

-- Pool C: Cross-Border Breakout (tiny partial index: only stories that passed the Viral Gate)
CREATE INDEX IF NOT EXISTS story_metrics_crossborder_hot
  ON story_metrics (hot_score DESC, slug DESC)
  WHERE state = 'listed'
    AND adult = false
    AND cultural_scope IN ('regional', 'universal')
    AND turns >= 200;

-- User taste profiles (genre affinity + readable locales) with Forced RLS
CREATE TABLE IF NOT EXISTS user_taste_profiles (
  user_id text PRIMARY KEY,
  genre_weights jsonb NOT NULL DEFAULT '{}'::jsonb,
  readable_locales text[] NOT NULL DEFAULT ARRAY['th', 'en'],
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE user_taste_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_taste_profiles FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS own_user_taste_profiles ON user_taste_profiles;
CREATE POLICY own_user_taste_profiles ON user_taste_profiles
  USING (user_id = current_setting('app.current_user_id', true))
  WITH CHECK (user_id = current_setting('app.current_user_id', true));
