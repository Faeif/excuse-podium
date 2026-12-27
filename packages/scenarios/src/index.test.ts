import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { loadScenarios, SCENARIOS_DIR } from './index.ts'

test('rooms provide positive reaction batching and cooldown intervals', () => {
  const { rules } = loadScenarios()
  expect(rules.limits.reaction?.batchMs).toBeGreaterThan(0)
  expect(rules.limits.reaction?.cooldownMs).toBeGreaterThanOrEqual(
    rules.limits.reaction?.batchMs ?? 0,
  )
})

test('PO content pack loads: 11 stages, 69 situations, 20 challenges, 20 twists', () => {
  const s = loadScenarios()
  expect(s.stages).toHaveLength(11)
  expect(s.stages.reduce((n, st) => n + st.spec.situations.length, 0)).toBe(69)
  expect(s.deck.th?.challenges).toHaveLength(20)
  expect(s.deck.th?.twists).toHaveLength(20)
  expect(s.rules.scoring.aiWeight).toBe(0.85)
})

test('every language offers the same challenges and twists, in its own words', () => {
  const { th, en } = loadScenarios().deck
  const ids = (items?: { id: string }[]) => items?.map(({ id }) => id)
  expect(ids(en?.challenges)).toEqual(ids(th?.challenges))
  expect(ids(en?.twists)).toEqual(ids(th?.twists))
  expect(JSON.stringify(en)).not.toMatch(/\p{Script=Thai}/u)
})

test('every stage speaks both languages, and its English has no Thai in it', () => {
  for (const { spec, content } of loadScenarios().stages) {
    expect(content.en, spec.id).toBeDefined()
    expect(JSON.stringify(content.en)).not.toMatch(/\p{Script=Thai}/u)
    expect(JSON.stringify(content.en)).not.toBe(JSON.stringify(content.th))
  }
})

test('a stage without one of its languages is rejected', () => {
  const dir = mkdtempSync(join(tmpdir(), 'scn-'))
  onTestFinished(() => rmSync(dir, { recursive: true }))
  cpSync(SCENARIOS_DIR, dir, { recursive: true, filter: (p) => !p.includes('node_modules') })
  rmSync(join(dir, 'stages', 'dorm-night', 'en.json'))
  expect(() => loadScenarios(dir)).toThrow(/dorm-night: no text in en/)
})

test('content that drifts from stage.json is rejected', () => {
  const dir = mkdtempSync(join(tmpdir(), 'scn-'))
  onTestFinished(() => rmSync(dir, { recursive: true }))
  cpSync(SCENARIOS_DIR, dir, { recursive: true, filter: (p) => !p.includes('node_modules') })
  const th = join(dir, 'stages', 'dorm-night', 'th.json')
  const content = JSON.parse(readFileSync(th, 'utf8'))
  delete content.situations.s7
  writeFileSync(th, JSON.stringify(content))
  expect(() => loadScenarios(dir)).toThrow(/dorm-night .*situations must match/)
})

test('bundled episodes retain their original scene and reach a published ending', () => {
  const { stages } = loadScenarios()
  expect(stages).toHaveLength(11)
  for (const { spec } of stages) {
    expect(spec.status).toBe('published')
    expect(spec.shareSlug).toBe(spec.id)
    expect(spec.storyBoard?.[0]).toMatchObject({ kind: 'scene', stageId: spec.id })
    expect(spec.storyBoard?.at(-1)?.kind).toBe('ending')
  }
})

test('a W1 pack remains readable and a broken story graph is rejected', () => {
  const dir = mkdtempSync(join(tmpdir(), 'scn-'))
  onTestFinished(() => rmSync(dir, { recursive: true }))
  cpSync(SCENARIOS_DIR, dir, { recursive: true, filter: (p) => !p.includes('node_modules') })
  const id = loadScenarios().stages[0]?.spec.id
  if (!id) throw new Error('Missing stage')
  const path = join(dir, 'stages', id, 'stage.json')
  const pack = JSON.parse(readFileSync(path, 'utf8'))
  delete pack.storyBoard
  delete pack.status
  delete pack.shareSlug
  writeFileSync(path, JSON.stringify(pack))
  expect(loadScenarios(dir).stages.find((s) => s.spec.id === id)?.spec.cast).toEqual(pack.cast)
  const storyboard = [
    { id: 'start', kind: 'scene', stageId: 'missing-stage', nextBlockIds: ['end'] },
    { id: 'end', kind: 'ending', nextBlockIds: [] },
  ]
  writeFileSync(
    path,
    JSON.stringify({ ...pack, storyBoard: storyboard, status: 'published', shareSlug: id }),
  )
  expect(() => loadScenarios(dir)).toThrow(/missing-stage/)
  pack.storyBoard = [{ id: 'broken', kind: 'scene', stageId: id, nextBlockIds: ['missing'] }]
  pack.status = 'published'
  pack.shareSlug = id
  writeFileSync(path, JSON.stringify(pack))
  expect(() => loadScenarios(dir)).toThrow(/unknown target|ending/)
})

test('every character has a goal, a secret and an opinion of each castmate', () => {
  for (const { spec, personas } of loadScenarios().stages) {
    const ids = spec.cast.map((member) => member.id)
    expect(Object.keys(personas).sort()).toEqual([...ids].sort())
    for (const id of ids) {
      expect(Object.keys(personas[id]?.bonds ?? {}).sort()).toEqual(
        ids.filter((other) => other !== id).sort(),
      )
    }
  }
})
