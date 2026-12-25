-- The name and face somebody makes stories under. Everyone may read these, and the API decides
-- who may change them. The account behind one never leaves the server.
CREATE TABLE creators (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id text NOT NULL UNIQUE,
 name text NOT NULL,
 face text NOT NULL,
 greeting text NOT NULL,
 pinned uuid,
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE creator_followers (
 creator_id uuid NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
 user_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(creator_id,user_id)
);
CREATE INDEX creator_followers_user ON creator_followers(user_id);

CREATE TABLE story_hearts (
 slug uuid NOT NULL,
 user_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(slug,user_id)
);
CREATE INDEX story_hearts_user ON story_hearts(user_id);

CREATE INDEX story_listings_author ON story_listings(author_id) WHERE state='listed';
CREATE INDEX story_plays_recent ON story_plays(started_at DESC);
