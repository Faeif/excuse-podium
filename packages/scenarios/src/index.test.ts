import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { loadScenarios, SCENARIOS_DIR } from './index.ts'

test('rooms provide positive reaction batching and cooldown intervals', () => {
  const { rules } = loadScenarios()
  expect(rules.limits.reaction?.batchMs).toBeGreaterThan(0)
  expect(rules.limits.reaction?.cooldownMs).toBeGreaterThanOrEqual(
    rules.limits.reaction?.batchMs ?? 0,
  )
})

test('PO content pack loads: 5 stages, 33 situations, 20 challenges, 20 twists', () => {
  const s = loadScenarios()
  expect(s.stages).toHaveLength(5)
  expect(s.stages.reduce((n, st) => n + st.spec.situations.length, 0)).toBe(33)
  expect(s.deck.th?.challenges).toHaveLength(20)
  expect(s.deck.th?.twists).toHaveLength(20)
  expect(s.rules.scoring.aiWeight).toBe(0.85)
})

test('content that drifts from stage.json is rejected', () => {
  const dir = mkdtempSync(join(tmpdir(), 'scn-'))
  cpSync(SCENARIOS_DIR, dir, { recursive: true, filter: (p) => !p.includes('node_modules') })
  const th = join(dir, 'stages', 'dorm-night', 'th.json')
  const content = JSON.parse(readFileSync(th, 'utf8'))
  delete content.situations.s7
  writeFileSync(th, JSON.stringify(content))
  expect(() => loadScenarios(dir)).toThrow(/dorm-night .*situations must match/)
})
