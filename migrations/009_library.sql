-- What somebody brought or made themselves: characters and places here, their files in the bucket.
CREATE TABLE library_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id text NOT NULL,
 request_key uuid NOT NULL,
 kind text NOT NULL CHECK (kind IN ('character','place','move')),
 name text NOT NULL,
 data jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,request_key)
);
CREATE INDEX library_items_user ON library_items(user_id,created_at DESC);
ALTER TABLE library_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE library_items FORCE ROW LEVEL SECURITY;
CREATE POLICY own_library_items ON library_items USING (user_id=current_setting('app.current_user_id',true));

-- Who drew the pictures in a published story.
ALTER TABLE created_story_versions ADD COLUMN IF NOT EXISTS artists text[] NOT NULL DEFAULT '{}';
