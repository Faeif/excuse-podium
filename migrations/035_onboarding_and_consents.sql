-- 035_onboarding_and_consents.sql
-- Append-only PDPA/GDPR consent ledger, adaptive onboarding state with dual-track attribution,
-- and in-app content report queue (App Store Guideline 1.2 + Notice-and-Takedown safe harbor).

CREATE TABLE IF NOT EXISTS consent_events (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         text NOT NULL,
  doc_kind        text NOT NULL CHECK (doc_kind IN ('terms','privacy','age_gate','marketing','analytics','pledge')),
  doc_version     text NOT NULL,
  action          text NOT NULL CHECK (action IN ('grant','withdraw')),
  source          text NOT NULL DEFAULT 'onboarding',
  locale          text NOT NULL DEFAULT 'th',
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS consent_events_user_idx
  ON consent_events (user_id, doc_kind, created_at DESC);

ALTER TABLE consent_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS consent_events_owner ON consent_events;
CREATE POLICY consent_events_owner ON consent_events
  USING (user_id = current_setting('app.current_user_id', true))
  WITH CHECK (user_id = current_setting('app.current_user_id', true));

CREATE TABLE IF NOT EXISTS user_onboarding_state (
  user_id                   text PRIMARY KEY,
  step                      integer NOT NULL DEFAULT 1 CHECK (step BETWEEN 1 AND 7),
  country                   text,
  doc_version               text,
  marketing_opt_in          boolean NOT NULL DEFAULT false,
  analytics_opt_in          boolean NOT NULL DEFAULT false,
  visual_styles             text[] NOT NULL DEFAULT '{}'::text[],
  preferred_genres          text[] NOT NULL DEFAULT '{}'::text[],
  character_types           text[] NOT NULL DEFAULT '{}'::text[],
  nickname                  text,
  pronoun                   text NOT NULL DEFAULT 'you' CHECK (pronoun IN ('she','he','they','you')),
  attribution_first_touch   jsonb,
  source_channel            text CHECK (source_channel IS NULL OR source_channel IN ('tiktok','instagram','x','youtube','friend','discord_line','search','other')),
  source_reward_claimed_at  timestamptz,
  pledge_accepted_at        timestamptz,
  welcome_seen_at           timestamptz,
  completed_at              timestamptz,
  updated_at                timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE user_onboarding_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_onboarding_state FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_onboarding_state_owner ON user_onboarding_state;
CREATE POLICY user_onboarding_state_owner ON user_onboarding_state
  USING (user_id = current_setting('app.current_user_id', true))
  WITH CHECK (user_id = current_setting('app.current_user_id', true));

CREATE TABLE IF NOT EXISTS content_reports (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id     text NOT NULL,
  target_kind     text NOT NULL CHECK (target_kind IN ('catalog','story','comment','post','creator')),
  target_id       text NOT NULL,
  reason          text NOT NULL CHECK (reason IN ('harassment','copyright','csam_safety','spam','adult_unmarked','other')),
  detail          text NOT NULL DEFAULT '',
  status          text NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS content_reports_target_idx
  ON content_reports (target_kind, target_id, created_at DESC);

ALTER TABLE content_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE content_reports FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS content_reports_owner ON content_reports;
CREATE POLICY content_reports_owner ON content_reports
  USING (reporter_id = current_setting('app.current_user_id', true))
  WITH CHECK (reporter_id = current_setting('app.current_user_id', true));
