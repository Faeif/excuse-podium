-- Asked once, before the first story that is only for adults. Never shown to anyone.
CREATE TABLE birthdays (
 user_id text PRIMARY KEY,
 born date NOT NULL CHECK (born >= '1900-01-01')
);
ALTER TABLE birthdays ENABLE ROW LEVEL SECURITY;
ALTER TABLE birthdays FORCE ROW LEVEL SECURITY;
CREATE POLICY own_birthday ON birthdays USING (user_id=current_setting('app.current_user_id',true));
