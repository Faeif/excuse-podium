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
git fetch -q origin

base=$(gh pr view "$pr" --json baseRefName -q .baseRefName)
tier=$(git diff --name-only "origin/$base...$sha" | node scripts/pr-tier.mjs)
author=$(gh pr view "$pr" --json author -q .author.login)
approvals=$(gh pr view "$pr" --json reviews -q "[.reviews[] | select(.state==\"APPROVED\" and .author.login!=\"$author\") | .author.login] | unique | length")
title=$(gh pr view "$pr" --json title -q .title)
echo "$title" | grep -qE '^(feat|fix|refactor|docs|test|chore|perf|ci|build|revert)(\([a-z0-9,-]+\))?!?: .+' || { echo "PR title must be a conventional commit (it becomes the squash commit)"; git switch -q "$back"; exit 1; }
echo "tier $tier, approvals from others: $approvals"
if [ "$tier" != A ] && [ "$approvals" -lt 1 ]; then
  echo "tier $tier needs an approving review from a teammate (see CONTRIBUTING.md)"; git switch -q "$back"; exit 1
fi

status() { gh api -X POST "repos/{owner}/{repo}/statuses/$sha" -f state="$1" -f context=local-ci -f description="$2" >/dev/null; }
# merge gate also runs browser e2e (skipped on push for speed)
if ! E2E=1 scripts/ci-local.sh || ! pnpm audit --prod --audit-level high; then
  status failure "local CI failed"; git switch -q "$back"; exit 1
fi
status success "local CI passed on $(hostname -s)"
head=$(gh pr view "$pr" --json headRefName -q .headRefName)
if [ "$base" = main ]; then gh pr merge "$pr" --merge
elif [ "$head" = dev ] || [ "$head" = main ]; then gh pr merge "$pr" --squash
else gh pr merge "$pr" --squash --delete-branch; fi # feature branches are single-use: delete local + remote
git switch -q "$base" && git pull -q --ff-only
