import { expect, test } from 'vitest'
import { tierOf } from './pr-tier.mjs'

test('docs, content and assets only are tier A', () => {
  expect(tierOf(['docs/PLAN.md', 'README.md'])).toBe('A')
  expect(
    tierOf([
      'packages/scenarios/stages/dorm-night/th.json',
      'packages/i18n/messages/en/common.json',
    ]),
  ).toBe('A')
  expect(tierOf(['packages/assets/manifest.json', 'scripts/asset-renames.json'])).toBe('A')
})

test('ordinary code is tier B', () => {
  expect(tierOf(['apps/web/src/stage/Stage.tsx'])).toBe('B')
  expect(tierOf(['docs/PLAN.md', 'packages/tokens/src/index.ts'])).toBe('B')
})

test('auth, scoring, prompts, contracts, game numbers, CI and infra are tier C', () => {
  for (const p of [
    'services/api/src/auth.ts',
    'services/worker/src/scoring/clamp.py',
    'packages/scenarios/prompts/judge.th.md',
    'packages/contracts/src/room.ts',
    'packages/scenarios/rules.json',
    '.githooks/pre-push',
    'scripts/merge-pr.sh',
    'infra/cloudrun.tf',
    'docs/SECURITY.md',
  ])
    expect(tierOf(['README.md', p]), p).toBe('C')
})
