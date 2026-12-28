-- One row per time a story is opened to play. Nothing in it says who played.
CREATE TABLE story_plays (
 id uuid PRIMARY KEY,
 slug text NOT NULL,
 version integer,
 node text NOT NULL,
 ending text,
 turns integer NOT NULL DEFAULT 0,
 started_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX story_plays_slug ON story_plays(slug,started_at DESC);

CREATE TABLE story_remixers (
 slug uuid NOT NULL,
 user_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(slug,user_id)
);
CREATE INDEX story_remixers_user ON story_remixers(user_id);
ALTER TABLE story_remixers ENABLE ROW LEVEL SECURITY;
ALTER TABLE story_remixers FORCE ROW LEVEL SECURITY;
CREATE POLICY count_story_remixers ON story_remixers FOR SELECT USING (true);
CREATE POLICY own_story_remixes ON story_remixers USING (user_id=current_setting('app.current_user_id',true));
