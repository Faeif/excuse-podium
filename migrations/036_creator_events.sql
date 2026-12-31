-- 036_creator_events.sql
-- First-party Creator Quest / Seasonal Event engine replacing external Notion + Google Form ops.
-- Prevents delete-and-republish fraud via UNIQUE (event_id, story_id) and unique-player SQL checks.

CREATE TABLE IF NOT EXISTS creator_events (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                  text UNIQUE NOT NULL,
  i18n_json             jsonb NOT NULL DEFAULT '{}'::jsonb,
  banner_url            text,
  starts_at             timestamptz NOT NULL,
  ends_at               timestamptz NOT NULL,
  rules_json            jsonb NOT NULL DEFAULT '{}'::jsonb,
  max_stories_per_user  integer NOT NULL DEFAULT 3 CHECK (max_stories_per_user BETWEEN 1 AND 10),
  reward_coins          integer NOT NULL DEFAULT 100 CHECK (reward_coins >= 0),
  continuity_multiplier integer NOT NULL DEFAULT 2 CHECK (continuity_multiplier BETWEEN 1 AND 5),
  active                boolean NOT NULL DEFAULT true,
  created_at            timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE creator_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS creator_events_public_read ON creator_events;
CREATE POLICY creator_events_public_read ON creator_events
  FOR SELECT USING (active = true);

CREATE TABLE IF NOT EXISTS creator_event_entries (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id                uuid NOT NULL REFERENCES creator_events(id) ON DELETE CASCADE,
  user_id                 text NOT NULL,
  story_id                text NOT NULL,
  status                  text NOT NULL DEFAULT 'joined' CHECK (status IN ('joined','qualified','rewarded','disqualified')),
  verified_turns          integer NOT NULL DEFAULT 0,
  verified_unique_players integer NOT NULL DEFAULT 0,
  criteria_json           jsonb NOT NULL DEFAULT '{}'::jsonb,
  joined_at               timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, story_id)
);
CREATE INDEX IF NOT EXISTS creator_event_entries_user_idx
  ON creator_event_entries (user_id, event_id);

ALTER TABLE creator_event_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_event_entries FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS creator_event_entries_owner ON creator_event_entries;
CREATE POLICY creator_event_entries_owner ON creator_event_entries
  USING (user_id = current_setting('app.current_user_id', true))
  WITH CHECK (user_id = current_setting('app.current_user_id', true));

CREATE TABLE IF NOT EXISTS user_badges (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     text NOT NULL,
  badge_id    text NOT NULL,
  frame_id    text,
  event_id    uuid REFERENCES creator_events(id) ON DELETE SET NULL,
  granted_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, badge_id)
);

ALTER TABLE user_badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_badges FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_badges_read_own ON user_badges;
CREATE POLICY user_badges_read_own ON user_badges
  USING (user_id = current_setting('app.current_user_id', true))
  WITH CHECK (user_id = current_setting('app.current_user_id', true));

-- Seed inaugural 10-day Creator Debut Quest (idempotent)
INSERT INTO creator_events (
  slug, i18n_json, banner_url, starts_at, ends_at, rules_json,
  max_stories_per_user, reward_coins, continuity_multiplier, active
) VALUES (
  'creator-debut-quest',
  '{
    "th": {
      "title": "ภารกิจนักสร้างรุ่นบุกเบิก",
      "subtitle": "สร้างเรื่องยาวคุณภาพติดแท็ก Only on EP รับ Badge กรอบโปรไฟล์ และสูงสุด 600 เหรียญ"
    },
    "en": {
      "title": "Creator Debut Quest",
      "subtitle": "Publish quality interactive sagas tagged Only on EP to earn exclusive badges, frames, and up to 600 coins"
    },
    "ko": {
      "title": "크리에이터 데뷔 퀘스트",
      "subtitle": "Only on EP 태그가 포함된 고품질 사가를 공개하고 한정 배지, 프레임, 최대 600코인을 받으세요"
    },
    "ja": {
      "title": "クリエイターデビュークエスト",
      "subtitle": "Only on EP タグ付きの高品質サーガを公開して限定バッジ・フレーム・最大600コインを獲得"
    }
  }'::jsonb,
  '/events-quest-banner.jpg',
  '2026-12-31T00:00:00Z',
  '2027-01-31T23:59:59Z',
  '{"minNodes":8,"minCast":2,"minEndings":3,"requiredTag":"Only on EP","minTurnsPerStory":500,"minUniquePlayers":30,"minTurnsPerPlayer":3}'::jsonb,
  3,
  100,
  2,
  true
)
ON CONFLICT (slug) DO NOTHING;
