-- Which endings somebody has reached, on whatever device, and what the next part needs to know.
CREATE TABLE story_progress (
 user_id text NOT NULL,
 story text NOT NULL,
 endings text[] NOT NULL,
 last jsonb NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,story)
);
ALTER TABLE story_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE story_progress FORCE ROW LEVEL SECURITY;
CREATE POLICY own_story_progress ON story_progress USING (user_id=current_setting('app.current_user_id',true));

-- Finds the part that goes on from a story.
CREATE INDEX created_story_versions_follows ON created_story_versions((story->'follows'->>'story')) WHERE story ? 'follows';
