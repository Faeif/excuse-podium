#!/usr/bin/env bash
# Local CI: every gate, in parallel. Same script runs in .github/workflows/ci.yml. Exit 0 only if all pass.
set -uo pipefail
cd "$(git rev-parse --show-toplevel)"
logs=$(mktemp -d)
trap 'rm -r "$logs"' EXIT
start=$(date +%s)

run() { local name=$1; shift; ( "$@" >"$logs/$name.log" 2>&1; echo $? >"$logs/$name.rc" ) & }
run biome       pnpm -s lint
run no-hardcode pnpm -s lint:no-hardcode
run typecheck   pnpm -s typecheck
run test        pnpm -s test
run lockfile    pnpm install --frozen-lockfile --offline --ignore-scripts --lockfile-only
run gitleaks    gitleaks git --no-banner --redact --log-opts=--max-count=200
run big-files   bash -c '! git ls-files -z | xargs -0 -I{} find {} -maxdepth 0 -size +2M | grep .'
if [ -f services/worker/pyproject.toml ]; then
  run worker bash -c 'cd services/worker && uv run ruff check . && uv run ruff format --check . && uv run pytest -q'
fi
if [ -f apps/web/package.json ]; then
  run web-build pnpm -s --filter ./apps/web build
  # e2e boots a browser (~15 s): off on push, on at merge (E2E=1)
  [ "${E2E:-0}" = 1 ] && run e2e pnpm -s --filter ./apps/web e2e
fi
wait

fail=0
for rc in "$logs"/*.rc; do
  name=$(basename "$rc" .rc)
  if [ "$(cat "$rc")" = 0 ]; then echo "  ok   $name"; else echo "  FAIL $name"; sed 's/^/       /' "$logs/$name.log" | tail -40; fail=1; fi
done
echo "local CI $([ $fail = 0 ] && echo passed || echo FAILED) in $(( $(date +%s) - start ))s"
exit $fail
