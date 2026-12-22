CREATE TABLE episodes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 author_id text NOT NULL,
 request_key uuid NOT NULL,
 episode jsonb NOT NULL,
 remix_policy text NOT NULL CHECK(remix_policy IN ('off','full','template')),
 forked_from_id uuid REFERENCES episodes(id) ON DELETE SET NULL,
 root_episode_id uuid,
 remix_count integer NOT NULL DEFAULT 0,
 UNIQUE(author_id,request_key)
);
CREATE UNIQUE INDEX episodes_slug ON episodes ((episode->>'shareSlug'));
CREATE INDEX episodes_author_page ON episodes(author_id,id DESC);
CREATE INDEX episodes_forks ON episodes(forked_from_id);
CREATE TABLE episode_remixers (
 source_id uuid REFERENCES episodes(id) ON DELETE CASCADE,
 user_id text NOT NULL,
 PRIMARY KEY(source_id,user_id)
);
CREATE INDEX episode_remixers_user ON episode_remixers(user_id);

ALTER TABLE episodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE episodes FORCE ROW LEVEL SECURITY;
CREATE POLICY owner_episodes ON episodes USING (author_id=current_setting('app.current_user_id',true));
CREATE POLICY read_published ON episodes FOR SELECT USING (episode->>'status'='published');
ALTER TABLE episode_remixers ENABLE ROW LEVEL SECURITY;
ALTER TABLE episode_remixers FORCE ROW LEVEL SECURITY;
CREATE POLICY own_remixes ON episode_remixers USING (user_id=current_setting('app.current_user_id',true));

CREATE POLICY count_remix ON episodes FOR UPDATE USING
 (pg_trigger_depth()=1 AND episode->>'status'='published' AND remix_policy<>'off');
CREATE FUNCTION count_episode_remix() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE episodes SET remix_count=remix_count+1 WHERE id=NEW.source_id
 AND author_id<>NEW.user_id AND episode->>'status'='published' AND remix_policy<>'off';
 IF NOT FOUND THEN RAISE EXCEPTION 'invalid remix source'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER update_remix_count AFTER INSERT ON episode_remixers
FOR EACH ROW EXECUTE FUNCTION count_episode_remix();
