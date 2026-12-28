-- Our own pen names and catalogue stories live in files, so these point at ids that no table has.
CREATE TABLE pen_name_followers (
 pen_name uuid NOT NULL,
 user_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(pen_name,user_id)
);
CREATE INDEX pen_name_followers_user ON pen_name_followers(user_id);

CREATE TABLE catalog_hearts (
 story text NOT NULL,
 user_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(story,user_id)
);
CREATE INDEX catalog_hearts_user ON catalog_hearts(user_id);
