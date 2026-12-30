-- Content-Addressed Storage (CAS sha256) index for creator-uploaded .glb/.vrm 3D models, face meshes, and externalized mega-code bundles.

CREATE TABLE IF NOT EXISTS creator_assets (
  id text PRIMARY KEY,
  author_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('glb', 'vrm', 'code', 'face-mesh')),
  sha256 text NOT NULL,
  bytes integer NOT NULL CHECK (bytes > 0),
  tri_count integer,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS creator_assets_sha_kind
  ON creator_assets(sha256, kind);

CREATE INDEX IF NOT EXISTS creator_assets_author
  ON creator_assets(author_id, created_at DESC);

ALTER TABLE creator_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_assets FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS public_read_creator_assets ON creator_assets;
CREATE POLICY public_read_creator_assets ON creator_assets
  FOR SELECT USING (true);

DROP POLICY IF EXISTS own_write_creator_assets ON creator_assets;
CREATE POLICY own_write_creator_assets ON creator_assets
  FOR INSERT WITH CHECK (author_id = current_setting('app.current_user_id', true));

DROP POLICY IF EXISTS own_delete_creator_assets ON creator_assets;
CREATE POLICY own_delete_creator_assets ON creator_assets
  FOR DELETE USING (author_id = current_setting('app.current_user_id', true));
