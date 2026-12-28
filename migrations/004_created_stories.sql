CREATE TABLE created_stories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 author_id text NOT NULL,
 request_key uuid NOT NULL,
 slug uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 draft jsonb NOT NULL,
 finished boolean NOT NULL DEFAULT false,
 version integer,
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(author_id,request_key)
);
CREATE INDEX created_stories_author ON created_stories(author_id,updated_at DESC);

-- A published version never changes, so someone in the middle of a story keeps the one they started.
CREATE TABLE created_story_versions (
 story_id uuid NOT NULL REFERENCES created_stories(id) ON DELETE CASCADE,
 author_id text NOT NULL,
 slug uuid NOT NULL,
 version integer NOT NULL,
 story jsonb NOT NULL,
 published_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(slug,version)
);
CREATE INDEX created_story_versions_story ON created_story_versions(story_id);

ALTER TABLE created_stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE created_stories FORCE ROW LEVEL SECURITY;
CREATE POLICY own_stories ON created_stories USING (author_id=current_setting('app.current_user_id',true));
ALTER TABLE created_story_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE created_story_versions FORCE ROW LEVEL SECURITY;
CREATE POLICY read_versions ON created_story_versions FOR SELECT USING (true);
CREATE POLICY own_versions ON created_story_versions USING (author_id=current_setting('app.current_user_id',true));
