#!/usr/bin/env bash
# Local CI: every gate, in parallel, then the browser tests. Same script runs in .github/workflows/ci.yml. Exit 0 only if all pass.
set -uo pipefail
cd "$(git rev-parse --show-toplevel)"

# FinOps hard lock: CI and tests must never make paid live LLM or voice API calls.
export LLM_MODE=mock
export VOICE_MODE=mock

logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT
start=$(date +%s)

redis_reachable=0
if node -e '
  const net = require("node:net");
  const raw = process.env.REDIS_URL || "redis://127.0.0.1:6379";
  let host = "127.0.0.1", port = 6379;
  try { const u = new URL(raw); host = u.hostname || host; port = Number(u.port) || port; } catch {}
  const sock = net.createConnection({ host, port, timeout: 500 });
  sock.on("connect", () => { sock.destroy(); process.exit(0); });
  sock.on("error", () => process.exit(1));
  sock.on("timeout", () => { sock.destroy(); process.exit(1); });
' 2>/dev/null; then
  redis_reachable=1
fi
require_redis="${REQUIRE_REDIS:-0}"
if [ "${CI:-}" = "true" ] || [ "$redis_reachable" = 1 ]; then
  require_redis=1
fi

run() { local name=$1; shift; ( "$@" >"$logs/$name.log" 2>&1; echo $? >"$logs/$name.rc" ) & }
run biome       pnpm -s lint
run no-hardcode pnpm -s lint:no-hardcode
run i18n-audit  node --experimental-strip-types packages/i18n/scripts/audit-i18n.ts
run typecheck   pnpm -s typecheck
run test        pnpm -s test
run lockfile    pnpm install --frozen-lockfile --prefer-offline --ignore-scripts --lockfile-only
if [ "${CI:-}" != "true" ] && command -v gitleaks >/dev/null 2>&1; then
  run gitleaks  gitleaks git --no-banner --redact --log-opts=--max-count=200
fi
run big-files   node -e '
  const { execFileSync } = require("node:child_process");
  const { statSync } = require("node:fs");
  const limit = 2 * 1024 * 1024;
  const files = execFileSync("git", ["ls-files", "-z"]).toString("utf8").split("\0").filter(Boolean);
  const bad = files.filter((f) => { try { return statSync(f).size > limit; } catch { return false; } });
  if (bad.length) { console.error("Files > 2MB:\n" + bad.join("\n")); process.exit(1); }
'
if [ -f services/api/package.json ] && [ "$require_redis" = 1 ]; then
  # Always isolate API integration tests on Redis DB 1 so parallel worker tests on DB 0 never collide.
  api_redis_url=$(node -e 'const u = new URL(process.env.REDIS_URL || "redis://127.0.0.1:6379"); u.pathname = "/1"; process.stdout.write(u.toString())')
  run api-integration env REQUIRE_REDIS=1 REDIS_URL="$api_redis_url" pnpm -s --filter ./services/api test:integration
fi
if [ -f services/worker/pyproject.toml ]; then
  run worker env REQUIRE_REDIS="$require_redis" bash -c 'cd services/worker && uv run --frozen ruff check . && uv run --frozen ruff format --check . && uv run --frozen pytest -q'
fi
if [ -f services/ops-fn/pyproject.toml ]; then
  run ops-fn bash -c 'cd services/ops-fn && uv run --frozen ruff check . && uv run --frozen ruff format --check . && uv run --frozen pytest -q'
fi
if [ -f apps/web/package.json ]; then
  run web-build pnpm -s --filter ./apps/web build
fi
wait
# Browsers (off on push, on at merge with E2E=1) come after the rest: next to them, a computer
# short of memory lets tests on both sides run out of time.
if [ -f apps/web/package.json ] && [ "${E2E:-0}" = 1 ]; then
  run e2e env GP04_LIVE="${GP04_LIVE:-${REQUIRE_REDIS:-0}}" pnpm -s --filter ./apps/web e2e
  wait
fi

if [ -f services/api/package.json ] && [ "$require_redis" = 0 ]; then
  echo "  skip api-integration (local Redis offline; start docker compose up -d or set REQUIRE_REDIS=1)"
fi

fail=0
for rc in "$logs"/*.rc; do
  name=$(basename "$rc" .rc)
  if [ "$(cat "$rc")" = 0 ]; then echo "  ok   $name"; else echo "  FAIL $name"; sed 's/^/       /' "$logs/$name.log" | tail -40; fail=1; fi
done
echo "local CI $([ $fail = 0 ] && echo passed || echo FAILED) in $(( $(date +%s) - start ))s"
exit $fail
