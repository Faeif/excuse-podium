-- Zero-downtime additive migration for v2.0.0 Social & Creator Hub:
-- 1. Unique case-insensitive @handle + WebP CAS avatar/banner + links + denormalized counters on creators
-- 2. Image asset kinds (avatar, banner, post-image) in creator_assets
-- 3. Unified social_comments (catalog/story/post, 1-level replies, spoiler flag, pin, hearts)
-- 4. X-style creator_posts (media, story card embed, hearts)
-- 5. In-app notifications, anonymous abuse reports (auto-hide >= 3), and user_blocks
-- Every new table enforces ENABLE + FORCE ROW LEVEL SECURITY.

-- 1. Creator @handle, custom media, links, and denormalized counters
ALTER TABLE creators
  ADD COLUMN IF NOT EXISTS handle text,
  ADD COLUMN IF NOT EXISTS handle_changed_at timestamptz,
  ADD COLUMN IF NOT EXISTS avatar_asset_id text,
  ADD COLUMN IF NOT EXISTS banner_asset_id text,
  ADD COLUMN IF NOT EXISTS links jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS show_likes boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS followers_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS posts_count integer NOT NULL DEFAULT 0;

ALTER TABLE creators
  DROP CONSTRAINT IF EXISTS creators_handle_format_check;

ALTER TABLE creators
  ADD CONSTRAINT creators_handle_format_check
  CHECK (handle IS NULL OR handle ~ '^[a-z0-9_]{3,24}$');

CREATE UNIQUE INDEX IF NOT EXISTS creators_handle_lower_uniq
  ON creators (lower(handle))
  WHERE handle IS NOT NULL;

-- 2. Expand creator_assets kind constraint to support WebP CAS images (avatar, banner, post-image)
ALTER TABLE creator_assets
  DROP CONSTRAINT IF EXISTS creator_assets_kind_check;

ALTER TABLE creator_assets
  ADD CONSTRAINT creator_assets_kind_check
  CHECK (kind IN ('glb', 'vrm', 'code', 'face-mesh', 'avatar', 'banner', 'post-image'));

-- 3. Unified Comments (catalog episodes, player-created stories, and creator posts)
CREATE TABLE IF NOT EXISTS social_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_kind text NOT NULL CHECK (target_kind IN ('catalog', 'story', 'post')),
  target_id text NOT NULL,
  parent_id uuid REFERENCES social_comments(id) ON DELETE CASCADE,
  author_id text NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 600),
  is_spoiler boolean NOT NULL DEFAULT false,
  is_pinned boolean NOT NULL DEFAULT false,
  hearts_count integer NOT NULL DEFAULT 0,
  replies_count integer NOT NULL DEFAULT 0,
  reports_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz,
  hidden_at timestamptz,
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS social_comments_feed_idx
  ON social_comments (target_kind, target_id, is_pinned DESC, created_at DESC, id DESC)
  WHERE parent_id IS NULL AND deleted_at IS NULL AND hidden_at IS NULL;

CREATE INDEX IF NOT EXISTS social_comments_replies_idx
  ON social_comments (parent_id, created_at ASC, id ASC)
  WHERE parent_id IS NOT NULL AND deleted_at IS NULL AND hidden_at IS NULL;

CREATE INDEX IF NOT EXISTS social_comments_author_idx
  ON social_comments (author_id, created_at DESC);

ALTER TABLE social_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_comments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS social_comments_read ON social_comments;
CREATE POLICY social_comments_read ON social_comments FOR SELECT USING (true);
DROP POLICY IF EXISTS social_comments_write ON social_comments;
CREATE POLICY social_comments_write ON social_comments
  FOR ALL USING (author_id = current_setting('app.current_user_id', true));

CREATE TABLE IF NOT EXISTS social_comment_hearts (
  comment_id uuid NOT NULL REFERENCES social_comments(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, user_id)
);

ALTER TABLE social_comment_hearts ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_comment_hearts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS social_comment_hearts_read ON social_comment_hearts;
CREATE POLICY social_comment_hearts_read ON social_comment_hearts FOR SELECT USING (true);
DROP POLICY IF EXISTS social_comment_hearts_write ON social_comment_hearts;
CREATE POLICY social_comment_hearts_write ON social_comment_hearts
  FOR ALL USING (user_id = current_setting('app.current_user_id', true));

-- 4. X-Style Creator Posts & Devlog Updates
CREATE TABLE IF NOT EXISTS creator_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  author_id text NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  kind text NOT NULL DEFAULT 'update' CHECK (kind IN ('update', 'release', 'teaser', 'poll')),
  media_asset_ids text[] NOT NULL DEFAULT '{}',
  attached_story_kind text CHECK (attached_story_kind IS NULL OR attached_story_kind IN ('catalog', 'story')),
  attached_story_id text,
  is_pinned boolean NOT NULL DEFAULT false,
  hearts_count integer NOT NULL DEFAULT 0,
  replies_count integer NOT NULL DEFAULT 0,
  reports_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  hidden_at timestamptz,
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS creator_posts_timeline_idx
  ON creator_posts (created_at DESC, id DESC)
  WHERE deleted_at IS NULL AND hidden_at IS NULL;

CREATE INDEX IF NOT EXISTS creator_posts_creator_idx
  ON creator_posts (creator_id, is_pinned DESC, created_at DESC, id DESC)
  WHERE deleted_at IS NULL AND hidden_at IS NULL;

ALTER TABLE creator_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_posts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS creator_posts_read ON creator_posts;
CREATE POLICY creator_posts_read ON creator_posts FOR SELECT USING (true);
DROP POLICY IF EXISTS creator_posts_write ON creator_posts;
CREATE POLICY creator_posts_write ON creator_posts
  FOR ALL USING (author_id = current_setting('app.current_user_id', true));

CREATE TABLE IF NOT EXISTS creator_post_hearts (
  post_id uuid NOT NULL REFERENCES creator_posts(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

ALTER TABLE creator_post_hearts ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_post_hearts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS creator_post_hearts_read ON creator_post_hearts;
CREATE POLICY creator_post_hearts_read ON creator_post_hearts FOR SELECT USING (true);
DROP POLICY IF EXISTS creator_post_hearts_write ON creator_post_hearts;
CREATE POLICY creator_post_hearts_write ON creator_post_hearts
  FOR ALL USING (user_id = current_setting('app.current_user_id', true));

-- 5. In-App Activity Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  actor_name text NOT NULL,
  actor_handle text,
  actor_face text,
  actor_avatar_asset_id text,
  kind text NOT NULL CHECK (kind IN ('comment', 'reply', 'heart', 'post_heart', 'follow')),
  target_url text NOT NULL,
  preview text NOT NULL DEFAULT '',
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_user_idx
  ON notifications (user_id, created_at DESC);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notifications_own ON notifications;
CREATE POLICY notifications_own ON notifications
  USING (user_id = current_setting('app.current_user_id', true));

-- 6. User Blocks (mute/block trolls from feed & commenting on own work)
CREATE TABLE IF NOT EXISTS user_blocks (
  user_id text NOT NULL,
  blocked_user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, blocked_user_id)
);

ALTER TABLE user_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_blocks FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_blocks_own ON user_blocks;
CREATE POLICY user_blocks_own ON user_blocks
  USING (user_id = current_setting('app.current_user_id', true));

-- 7. Anonymous Abuse Reports for Comments & Posts (auto-hide at >= 3 unique reporters)
CREATE TABLE IF NOT EXISTS social_reports (
  target_kind text NOT NULL CHECK (target_kind IN ('comment', 'post')),
  target_id uuid NOT NULL,
  reporter_hash text NOT NULL,
  reason text NOT NULL DEFAULT 'spam',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (target_kind, target_id, reporter_hash)
);

ALTER TABLE social_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_reports FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS social_reports_own ON social_reports;
CREATE POLICY social_reports_own ON social_reports
  USING (reporter_hash = current_setting('app.current_user_id', true));
