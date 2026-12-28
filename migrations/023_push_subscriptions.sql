-- Web Push device subscriptions with per-category preferences and strict user-scoped RLS.
-- Uses 023 so it does not collide with 022_claimed_free_grants.sql.

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  locale text NOT NULL DEFAULT 'th' CHECK (char_length(locale) BETWEEN 2 AND 12),
  prefs jsonb NOT NULL DEFAULT '{"challenge_reply":true,"voice_ready":true,"story_review":true,"story_milestone":true,"inbox_message":true,"daily_reminder":false}'::jsonb,
  quiet_hours_enabled boolean NOT NULL DEFAULT true,
  user_agent text,
  fail_count integer NOT NULL DEFAULT 0 CHECK (fail_count >= 0),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS push_subscriptions_user_recent
  ON push_subscriptions (user_id, created_at DESC);

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS own_push_subscriptions ON push_subscriptions;
CREATE POLICY own_push_subscriptions ON push_subscriptions
  USING (user_id = current_setting('app.current_user_id', true))
  WITH CHECK (user_id = current_setting('app.current_user_id', true));
