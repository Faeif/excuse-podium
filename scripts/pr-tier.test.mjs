import { expect, test } from 'vitest'
import { tierOf } from './pr-tier.mjs'

test('docs, content, assets, tokens and isolated web UI are tier A (self-merge after CI)', () => {
  expect(tierOf(['docs/PLAN.md', 'README.md'])).toBe('A')
  expect(
    tierOf([
      'packages/scenarios/stages/dorm-night/th.json',
      'packages/i18n/messages/en/common.json',
    ]),
  ).toBe('A')
  expect(
    tierOf([
      'packages/assets/manifest.json',
      'packages/assets/audio-manifest.json',
      'scripts/asset-renames.json',
    ]),
  ).toBe('A')
  expect(tierOf(['apps/web/src/stage/Stage.tsx', 'packages/tokens/src/index.ts'])).toBe('A')
})

test('empty diff defaults conservatively to tier B', () => {
  expect(tierOf([])).toBe('B')
})

test('contracts, backend services, auth, scoring, FSM, prompts, CI, root config and infra are tier B', () => {
  for (const p of [
    'services/api/src/routes/rooms.ts',
    'services/api/src/roomAuth.ts',
    'services/api/src/room_fsm.ts',
    'services/worker/src/scoring/clamp.py',
    'services/worker/src/prompts_th.json',
    'packages/scenarios/prompts/judge.th.md',
    'packages/contracts/src/room.ts',
    'packages/scenarios/rules.json',
    '.githooks/pre-push',
    'scripts/merge-pr.sh',
    'scripts/check-no-hardcode.mjs',
    'package.json',
    'pnpm-lock.yaml',
    'infra/cloudrun.tf',
    'docs/SECURITY.md',
    'migrations/001_init.sql',
  ])
    expect(tierOf(['README.md', p]), p).toBe('B')
})
