-- 037_creator_studio_v4.sql
-- Resumable Autonomous Build Jobs, Vision-to-VisualDNA SHA-256 cache, and AI Production Audit gate.

CREATE TABLE IF NOT EXISTS story_build_jobs (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id        uuid NOT NULL REFERENCES created_stories(id) ON DELETE CASCADE,
  author_id       text NOT NULL,
  idempotency_key text NOT NULL,
  mode            text NOT NULL DEFAULT 'instant'
    CHECK (mode IN ('instant', 'planned', 'expand_arc', 'polish', 'prompt_import')),
  package_id      text NOT NULL DEFAULT 'quick-2d'
    CHECK (package_id IN ('manual', 'procedural', 'quick-2d', 'custom-ref', 'epic-saga')),
  status          text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'completed', 'failed', 'cancelled')),
  stage           text NOT NULL DEFAULT 'outline'
    CHECK (stage IN ('outline', 'cast_anchors', 'art_factory', 'act_scripts', 'voice_pair', 'quality_audit', 'done')),
  quoted_coins    integer NOT NULL DEFAULT 0 CHECK (quoted_coins >= 0),
  settled_coins   integer NOT NULL DEFAULT 0 CHECK (settled_coins >= 0),
  coin_hold_key   text,
  progress_json   jsonb NOT NULL DEFAULT '[]'::jsonb,
  checkpoint_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  production_score smallint,
  error_code      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (author_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS story_build_jobs_story_idx
  ON story_build_jobs (story_id, created_at DESC);

ALTER TABLE story_build_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE story_build_jobs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS story_build_jobs_owner ON story_build_jobs;
CREATE POLICY story_build_jobs_owner ON story_build_jobs
  USING (author_id = current_setting('app.current_user_id', true))
  WITH CHECK (author_id = current_setting('app.current_user_id', true));

CREATE TABLE IF NOT EXISTS vision_dna_cache (
  sha256         text PRIMARY KEY,
  visual_dna     jsonb NOT NULL,
  safety_verdict text NOT NULL DEFAULT 'safe' CHECK (safety_verdict IN ('safe', 'adult', 'blocked')),
  created_at     timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE created_stories
  ADD COLUMN IF NOT EXISTS ai_audit_passed  boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS production_score smallint,
  ADD COLUMN IF NOT EXISTS audit_report     jsonb,
  ADD COLUMN IF NOT EXISTS audit_rev        integer;
