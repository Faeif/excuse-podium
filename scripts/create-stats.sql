-- The numbers of docs/CREATE-PLAN.md section 9, for the last 30 days. Read only.
-- Needs a database role that may read past the per-person rules (the owner role on Neon can).
\pset footer off
SELECT count(*) AS plays,
  round(100.0*count(ending)/nullif(count(*),0)) AS finished_percent
FROM story_plays WHERE started_at>now()-interval '30 days';

SELECT count(*) AS stories,
  round(100.0*count(*) FILTER (WHERE finished)/nullif(count(*),0)) AS played_to_the_end_percent,
  round(100.0*count(version)/nullif(count(*),0)) AS shared_percent,
  count(*) FILTER (WHERE draft ? 'basedOn') AS made_from_another
FROM created_stories WHERE updated_at>now()-interval '30 days';

SELECT count(*) AS remixers,
  round(100.0*count(*)/nullif((SELECT count(*) FROM story_plays
    WHERE ending IS NOT NULL AND started_at>now()-interval '30 days'),0)) AS remix_per_100_finished
FROM story_remixers WHERE created_at>now()-interval '30 days';

SELECT model, outcome, recipe IS NOT NULL AS from_recipe, count(*) AS messages,
  round(avg(usd),5) AS usd_each, round(max(usd),5) AS usd_max,
  round(avg(duration_ms)/1000.0) AS seconds_each
FROM ai_usage WHERE created_at>now()-interval '30 days' GROUP BY 1,2,3 ORDER BY messages DESC;
