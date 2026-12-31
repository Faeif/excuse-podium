-- Allow 'story-ref' creator reference images in Content-Addressed Storage (CAS).
-- Idempotent constraint upgrade so POST /api/create/analyze-reference and GET /api/assets/cas.story-ref.* persist cleanly.

ALTER TABLE creator_assets DROP CONSTRAINT IF EXISTS creator_assets_kind_check;
ALTER TABLE creator_assets
  ADD CONSTRAINT creator_assets_kind_check
  CHECK (
    kind IN (
      'glb',
      'vrm',
      'code',
      'face-mesh',
      'avatar',
      'banner',
      'post-image',
      'story-ref'
    )
  );
