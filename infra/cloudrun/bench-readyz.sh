#!/usr/bin/env bash
set -euo pipefail

CLOUD_RUN_URL="${1:?usage: infra/cloudrun/bench-readyz.sh <CLOUD_RUN_URL> [RUNS]}"
RUNS="${2:-20}"

if [[ ! "${CLOUD_RUN_URL}" =~ ^https?:// ]]; then
  echo "CLOUD_RUN_URL must start with http:// or https://" >&2
  exit 1
fi

URL="${CLOUD_RUN_URL%/}/readyz"

if [[ ! "${RUNS}" =~ ^[0-9]+$ ]] || (( RUNS < 1 || RUNS > 200 )); then
  echo "RUNS must be an integer between 1 and 200" >&2
  exit 1
fi

TMP_JSONL=$(mktemp)
trap 'rm -f "${TMP_JSONL}"' EXIT

for i in $(seq 1 "${RUNS}"); do
  OUT=$(curl -sS --max-time 10 -w $'\n%{http_code}\n%{time_total}' -- "${URL}" || printf '\n000\n10.000')
  TIME_SEC=$(printf '%s\n' "${OUT}" | tail -n 1)
  CODE=$(printf '%s\n' "${OUT}" | tail -n 2 | head -n 1)
  BODY=$(printf '%s\n' "${OUT}" | sed '$d' | sed '$d')
  node -e '
    const [run, code, timeSec, raw] = process.argv.slice(1)
    let body = {}
    try { body = JSON.parse(raw) } catch {}
    console.log(JSON.stringify({
      run: Number(run),
      status: Number(code),
      totalMs: Math.round(Number(timeSec) * 1000),
      pgOk: Boolean(body?.postgres?.ok),
      pgRttMs: typeof body?.postgres?.rttMs === "number" ? body.postgres.rttMs : null,
      redisOk: Boolean(body?.redis?.ok),
      redisRttMs: typeof body?.redis?.rttMs === "number" ? body.redis.rttMs : null,
    }))
  ' "${i}" "${CODE}" "${TIME_SEC}" "${BODY}" >> "${TMP_JSONL}"
done

node -e '
  const fs = require("node:fs")
  const rows = fs.readFileSync(process.argv[1], "utf8").trim().split("\n").map((l) => JSON.parse(l))
  const okRows = rows.filter((r) => r.status === 200 && r.pgOk && r.redisOk)
  const stats = (vals) => {
    const sorted = vals.filter((v) => typeof v === "number").sort((a, b) => a - b)
    if (!sorted.length) return { min: null, avg: null, p95: null, max: null }
    const sum = sorted.reduce((a, b) => a + b, 0)
    const p95Idx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)
    return {
      min: sorted[0],
      avg: Math.round(sum / sorted.length),
      p95: sorted[p95Idx],
      max: sorted[sorted.length - 1],
    }
  }
  const total = stats(rows.map((r) => r.totalMs))
  const pg = stats(rows.map((r) => r.pgRttMs))
  const redis = stats(rows.map((r) => r.redisRttMs))
  console.log(`Target: ${process.argv[2]}`)
  console.log(`Success: ${okRows.length}/${rows.length} (HTTP 200 + postgres.ok + redis.ok)`)
  console.log(`Run 1 (cold-start incl.): total=${rows[0].totalMs}ms, pg=${rows[0].pgRttMs}ms, redis=${rows[0].redisRttMs}ms`)
  console.log("")
  console.log("| Metric | Min (ms) | Avg (ms) | p95 (ms) | Max (ms) |")
  console.log("| :--- | :---: | :---: | :---: | :---: |")
  console.log(`| Total HTTP \`/readyz\` | ${total.min} | ${total.avg} | ${total.p95} | ${total.max} |`)
  console.log(`| Postgres \`rttMs\` | ${pg.min} | ${pg.avg} | ${pg.p95} | ${pg.max} |`)
  console.log(`| Redis \`rttMs\` | ${redis.min} | ${redis.avg} | ${redis.p95} | ${redis.max} |`)
  if (okRows.length !== rows.length) process.exit(1)
' "${TMP_JSONL}" "${URL}"
