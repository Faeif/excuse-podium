-- What each app somebody connected did last, so that its person can see it at work.
CREATE TABLE connector_activity (
 user_id text NOT NULL,
 client_id text NOT NULL,
 at timestamptz NOT NULL DEFAULT now(),
 did text,
 story_id uuid,
 PRIMARY KEY(user_id,client_id)
);
ALTER TABLE connector_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE connector_activity FORCE ROW LEVEL SECURITY;
CREATE POLICY own_connector_activity ON connector_activity USING (user_id=current_setting('app.current_user_id',true));
