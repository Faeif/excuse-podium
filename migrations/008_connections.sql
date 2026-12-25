-- Counts the changes of a story, so that two places editing it notice each other.
ALTER TABLE created_stories ADD COLUMN IF NOT EXISTS rev integer NOT NULL DEFAULT 1;

-- How many changes the apps somebody connected made for them in a month.
CREATE TABLE connector_usage (
 user_id text NOT NULL,
 month text NOT NULL,
 edits integer NOT NULL CHECK (edits >= 0),
 PRIMARY KEY(user_id,month)
);
ALTER TABLE connector_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE connector_usage FORCE ROW LEVEL SECURITY;
CREATE POLICY own_connector_usage ON connector_usage USING (user_id=current_setting('app.current_user_id',true));
