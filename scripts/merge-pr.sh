#!/usr/bin/env bash
# Merge a PR only after local CI passes on its merged state with base; records a "local-ci" commit status on GitHub.
set -euo pipefail
pr=${1:?usage: scripts/merge-pr.sh <pr-number>}
cd "$(git rev-parse --show-toplevel)"
[ -z "$(git status --porcelain)" ] || { echo "working tree not clean"; exit 1; }

back=$(git branch --show-current)
back_ref=${back:-$(git rev-parse HEAD)}
merged_preview=0

cleanup() {
  if [ "$merged_preview" = 1 ]; then
    git merge --abort >/dev/null 2>&1 || true
    merged_preview=0
  fi
  if [ -n "$back" ] && git show-ref --verify --quiet "refs/heads/$back"; then
    git switch -q "$back" 2>/dev/null || true
  elif [ -z "$back" ]; then
    git switch -q --detach "$back_ref" 2>/dev/null || true
  fi
}
trap cleanup EXIT

git fetch -q origin
gh pr checkout "$pr" >/dev/null
sha=$(git rev-parse HEAD)
[ "$sha" = "$(gh pr view "$pr" --json headRefOid -q .headRefOid)" ] || { echo "local head differs from PR head; push or pull first"; exit 1; }

base=$(gh pr view "$pr" --json baseRefName -q .baseRefName)
head=$(gh pr view "$pr" --json headRefName -q .headRefName)
changed=$(git diff --name-only "origin/$base...$sha")
tier=$(printf '%s\n' "$changed" | node scripts/pr-tier.mjs)
author=$(gh pr view "$pr" --json author -q .author.login)
approvals=$(gh pr view "$pr" --json latestReviews -q "[.latestReviews[] | select(.state==\"APPROVED\" and .author.login!=\"$author\")] | length")
changes_requested=$(gh pr view "$pr" --json latestReviews -q "[.latestReviews[] | select(.state==\"CHANGES_REQUESTED\")] | length")
title=$(gh pr view "$pr" --json title -q .title)

echo "$title" | grep -qE '^(feat|fix|refactor|docs|test|chore|perf|ci|build|revert)(\([a-z0-9,-]+\))?!?: .+' || {
  echo "PR title must be a conventional commit (it becomes the squash commit)"
  exit 1
}
echo "tier $tier, latest approvals from others: $approvals, changes requested: $changes_requested"
if [ "$changes_requested" -gt 0 ]; then
  echo "PR has unresolved CHANGES_REQUESTED reviews"
  exit 1
fi
if [ "$tier" != A ] && [ "$approvals" -lt 1 ] && [ "${OWNER_OVERRIDE:-0}" != 1 ]; then
  echo "tier $tier needs an approving review from a teammate (see CONTRIBUTING.md; repo owner emergency: OWNER_OVERRIDE=1)"
  exit 1
fi

# Sync dependencies if lockfile differs from current install
if printf '%s\n' "$changed" | grep -qE '^(pnpm-lock\.yaml|package\.json|.*/package\.json)$'; then
  pnpm install --frozen-lockfile --prefer-offline >/dev/null
fi

# Test against the actual post-merge tree with origin/$base so stale branches cannot break base
if ! git merge-base --is-ancestor "origin/$base" "$sha"; then
  git merge --no-commit --no-ff "origin/$base" >/dev/null
  merged_preview=1
fi

# Run browser E2E only when web, packages, or API changed (skip for pure docs/config/ops-fn/worker PRs)
run_e2e=0
if printf '%s\n' "$changed" | grep -qE '^(apps/web/|packages/|services/api/)'; then
  run_e2e=1
fi

status() { gh api -X POST "repos/{owner}/{repo}/statuses/$sha" -f state="$1" -f context=local-ci -f description="$2" >/dev/null; }
if ! E2E="$run_e2e" scripts/ci-local.sh; then
  status failure "local CI failed"
  exit 1
fi

if [ "$merged_preview" = 1 ]; then
  git merge --abort >/dev/null 2>&1 || true
  merged_preview=0
fi

# Security audit is advisory (warning only) so campus Wi-Fi or zero-day CVEs cannot freeze demo merges
if ! pnpm audit --prod --audit-level high >/dev/null 2>&1; then
  echo "WARNING: pnpm audit reported advisories or was unreachable (run 'make audit' to inspect)" >&2
fi

status success "local CI (E2E=$run_e2e) passed on $(hostname -s)"
if [ "$tier" != A ] && [ "$approvals" -lt 1 ] && [ "${OWNER_OVERRIDE:-0}" = 1 ]; then
  gh pr comment "$pr" --body "Owner-override merge (\`OWNER_OVERRIDE=1\`); local CI (E2E=$run_e2e) passed on \`$sha\`." >/dev/null
fi

# Switch to base before merging so gh never hijacks local checkout to main
back="$base"
git switch -q "$base" && git pull -q --ff-only
if [ "$base" = main ]; then
  gh pr merge "$pr" --merge
elif [ "$head" = dev ] || [ "$head" = main ]; then
  gh pr merge "$pr" --squash --subject "$title (#$pr)"
else
  gh pr merge "$pr" --squash --delete-branch --subject "$title (#$pr)"
fi
git pull -q --ff-only
