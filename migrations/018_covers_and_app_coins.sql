-- What a creator says about themselves, where they stand, and the ring around their face.
ALTER TABLE creators ADD COLUMN about text NOT NULL DEFAULT '';
ALTER TABLE creators ADD COLUMN home text;
ALTER TABLE creators ADD COLUMN frame text NOT NULL DEFAULT 'marquee';

-- How many coins a day the AI apps somebody connected may spend. Without a row it is none.
CREATE TABLE connector_coins (
 user_id text PRIMARY KEY,
 per_day integer NOT NULL CHECK (per_day>=0),
 day text NOT NULL DEFAULT '',
 used integer NOT NULL DEFAULT 0 CHECK (used>=0)
);
ALTER TABLE connector_coins ENABLE ROW LEVEL SECURITY;
ALTER TABLE connector_coins FORCE ROW LEVEL SECURITY;
CREATE POLICY own_connector_coins ON connector_coins USING (user_id=current_setting('app.current_user_id',true));
