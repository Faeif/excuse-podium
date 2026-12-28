#!/bin/sh
# build.sh <story id>...: turns src/<id>.py into catalog/plays/<id>.json, then plays it a few thousand times
cd "$(dirname "$0")" || exit 1
for id in "$@"; do
  echo "== $id"
  PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=. python3 "src/$id.py" 2>&1 | tail -12
  python3 toolong.py "$id"
  (cd ../../.. && node_modules/.bin/biome check --write "packages/scenarios/catalog/plays/$id.json" >/dev/null 2>&1; node packages/scenarios/scripts/play.ts check "$id")
done
