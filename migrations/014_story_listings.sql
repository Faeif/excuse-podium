-- Where a published story stands with the public page. The API decides who may change it:
-- people who review work on stories that are not theirs.
CREATE TABLE story_listings (
 slug uuid PRIMARY KEY,
 story_id uuid NOT NULL REFERENCES created_stories(id) ON DELETE CASCADE,
 author_id text NOT NULL,
 version integer NOT NULL,
 state text NOT NULL CHECK (state IN ('link','waiting','listed','refused','blocked')),
 reason text,
 asked_at timestamptz NOT NULL DEFAULT now(),
 decided_at timestamptz,
 decided_by text
);
CREATE INDEX story_listings_page ON story_listings(decided_at DESC,slug DESC) WHERE state='listed';
CREATE INDEX story_listings_waiting ON story_listings(asked_at) WHERE state='waiting';

-- The reporter is a keyed fingerprint, only there to count each person once.
CREATE TABLE story_reports (
 slug uuid NOT NULL REFERENCES story_listings(slug) ON DELETE CASCADE,
 reporter text NOT NULL,
 kind text NOT NULL,
 note text,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(slug,reporter)
);
