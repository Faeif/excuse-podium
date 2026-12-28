-- What each AI request really cost. Kept without what was written.
CREATE TABLE ai_usage (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 user_id text NOT NULL,
 purpose text NOT NULL,
 model text NOT NULL,
 recipe text,
 outcome text NOT NULL,
 input_tokens integer NOT NULL,
 output_tokens integer NOT NULL,
 usd numeric(12,6) NOT NULL,
 duration_ms integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_usage_user ON ai_usage(user_id,created_at DESC);

ALTER TABLE ai_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_usage FORCE ROW LEVEL SECURITY;
CREATE POLICY own_ai_usage ON ai_usage USING (user_id=current_setting('app.current_user_id',true));
