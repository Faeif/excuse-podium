#!/usr/bin/env bash
# Merge a PR only after local CI passes on its exact head commit; records a "local-ci" commit status on GitHub.
set -euo pipefail
pr=${1:?usage: scripts/merge-pr.sh <pr-number>}
cd "$(git rev-parse --show-toplevel)"
[ -z "$(git status --porcelain)" ] || { echo "working tree not clean"; exit 1; }

back=$(git branch --show-current)
gh pr checkout "$pr" >/dev/null
sha=$(git rev-parse HEAD)
[ "$sha" = "$(gh pr view "$pr" --json headRefOid -q .headRefOid)" ] || { echo "local head differs from PR head; push or pull first"; git switch -q "$back"; exit 1; }

status() { gh api -X POST "repos/{owner}/{repo}/statuses/$sha" -f state="$1" -f context=local-ci -f description="$2" >/dev/null; }
if ! scripts/ci-local.sh || ! pnpm audit --prod --audit-level high; then
  status failure "local CI failed"; git switch -q "$back"; exit 1
fi
status success "local CI passed on $(hostname -s)"
base=$(gh pr view "$pr" --json baseRefName -q .baseRefName)
if [ "$base" = main ]; then gh pr merge "$pr" --merge; else gh pr merge "$pr" --squash; fi
git switch -q "$base" && git pull -q --ff-only
