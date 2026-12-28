import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  EndingCondition,
  EpisodeBgmSpec,
  EpisodeRunState,
  LocalizedEpisodeOverlay,
  MeterSpec,
  RemixPolicy,
  type StoryBlockNode,
  validateEpisodeReachability,
} from './index.ts'

const fixturesDir = resolve(dirname(fileURLToPath(import.meta.url)), '../fixtures')

function loadFixture<T = unknown>(name: string): T {
  return JSON.parse(readFileSync(resolve(fixturesDir, name), 'utf8')) as T
}

describe('EpisodeRunner & Story Reachability Validator', () => {
  it('accepts a valid multi-scene branching episode (1 branch converging to 2 endings)', () => {
    const blocks: StoryBlockNode[] = [
      {
        id: 'scene-1',
        kind: 'scene',
        nextBlockIds: ['narrator-2'],
        stageId: 'classroom-r301',
        inputMode: 'simultaneous_clip',
      },
      { id: 'narrator-2', kind: 'narrator', nextBlockIds: ['scene-2'] },
      {
        id: 'scene-2',
        kind: 'scene',
        nextBlockIds: ['branch-1'],
        stageId: 'rooftop-mookata',
        inputMode: 'live_turn',
      },
      { id: 'branch-1', kind: 'branch', nextBlockIds: ['scene-3a', 'interlude-3b'] },
      { id: 'scene-3a', kind: 'scene', nextBlockIds: ['scene-4'], inputMode: 'live_turn' },
      { id: 'interlude-3b', kind: 'interlude', nextBlockIds: ['scene-4'] },
      {
        id: 'scene-4',
        kind: 'scene',
        nextBlockIds: ['ending-yes', 'ending-no'],
        inputMode: 'live_turn',
      },
      { id: 'ending-yes', kind: 'ending', nextBlockIds: [] },
      { id: 'ending-no', kind: 'ending', nextBlockIds: [] },
    ]
    const res = validateEpisodeReachability(blocks)
    expect(res.valid).toBe(true)
    expect(res.reachableEndings).toEqual(['ending-yes', 'ending-no'])
  })

  it('rejects cycles, disconnected orphans, duplicate branch targets, and >5 scenes', () => {
    const orphanAndCycle: StoryBlockNode[] = [
      { id: 'scene-1', kind: 'scene', nextBlockIds: ['ending-1'] },
      { id: 'ending-1', kind: 'ending', nextBlockIds: [] },
      { id: 'orphan-a', kind: 'scene', nextBlockIds: ['orphan-b'] },
      { id: 'orphan-b', kind: 'scene', nextBlockIds: ['orphan-a'] },
    ]
    const resOrphan = validateEpisodeReachability(orphanAndCycle)
    expect(resOrphan.valid).toBe(false)
    expect(resOrphan.errors.some((e) => e.includes('unreachable'))).toBe(true)
    expect(resOrphan.errors.some((e) => e.includes('cycle'))).toBe(true)

    const dupBranch: StoryBlockNode[] = [
      { id: 'branch-1', kind: 'branch', nextBlockIds: ['ending-1', 'ending-1'] },
      { id: 'ending-1', kind: 'ending', nextBlockIds: [] },
    ]
    const resDup = validateEpisodeReachability(dupBranch)
    expect(resDup.valid).toBe(false)
    expect(resDup.errors.some((e) => e.includes('duplicate'))).toBe(true)

    const tooManyScenes: StoryBlockNode[] = [
      { id: 's1', kind: 'scene', nextBlockIds: ['s2'] },
      { id: 's2', kind: 'scene', nextBlockIds: ['s3'] },
      { id: 's3', kind: 'scene', nextBlockIds: ['s4'] },
      { id: 's4', kind: 'scene', nextBlockIds: ['s5'] },
      { id: 's5', kind: 'scene', nextBlockIds: ['s6'] },
      { id: 's6', kind: 'scene', nextBlockIds: ['end'] },
      { id: 'end', kind: 'ending', nextBlockIds: [] },
    ]
    expect(validateEpisodeReachability(tooManyScenes).valid).toBe(false)
  })

  it('enforces EndingCondition, MeterSpec bounds, and EpisodeRunState carryOver caps', () => {
    expect(EndingCondition.safeParse({ meterId: 'heart', min: 60, max: 100 }).success).toBe(true)
    expect(EndingCondition.safeParse({ requiredItem: 'ชานมไข่มุก' }).success).toBe(true)
    expect(EndingCondition.safeParse({ meterId: 'heart', min: 80, max: 20 }).success).toBe(false)
    expect(EndingCondition.safeParse({ requiredItem: 'key', min: 50 }).success).toBe(false)
    expect(EndingCondition.safeParse({ meterId: 'heart' }).success).toBe(false)

    expect(
      MeterSpec.safeParse({
        id: 'suspicion',
        label: 'ความสงสัย',
        scope: 'per_player',
        direction: 'lower_wins',
        start: 50,
        min: 0,
        max: 100,
        carryOver: true,
      }).success,
    ).toBe(true)

    expect(
      MeterSpec.safeParse({
        id: 'broken',
        label: 'พัง',
        scope: 'shared',
        direction: 'higher_wins',
        start: 120,
        min: 0,
        max: 100,
        carryOver: false,
      }).success,
    ).toBe(false)

    expect(
      EpisodeRunState.safeParse({
        episodeId: 'rooftop-confession',
        currentBlockId: 'scene-2',
        currentBlockKind: 'scene',
        visitedBlockIds: ['scene-1', 'scene-2'],
        carryOver: {
          meters: { heart: 40 },
          items: ['1', '2', '3'],
          memoryQuotes: [],
          secretsUnlocked: [],
        },
        unlockedEndingId: null,
      }).success,
    ).toBe(false)
  })

  it('validates shared golden fixtures for RemixPolicy, EpisodeBgmSpec, and LocalizedEpisodeOverlay', () => {
    const valid = loadFixture<{
      remixPolicies: unknown[]
      bgmSpecs: unknown[]
      localizedOverlays: unknown[]
    }>('episode-extensions.valid.json')
    for (const p of valid.remixPolicies) expect(() => RemixPolicy.parse(p)).not.toThrow()
    for (const b of valid.bgmSpecs) expect(() => EpisodeBgmSpec.parse(b)).not.toThrow()
    for (const o of valid.localizedOverlays) {
      expect(() => LocalizedEpisodeOverlay.parse(o)).not.toThrow()
    }

    const invalid = loadFixture<{
      invalidRemixPolicies: unknown[]
      invalidBgmSpecs: unknown[]
      invalidLocalizedOverlays: unknown[]
    }>('episode-extensions.invalid.json')
    for (const p of invalid.invalidRemixPolicies) {
      expect(RemixPolicy.safeParse(p).success).toBe(false)
    }
    for (const b of invalid.invalidBgmSpecs) {
      expect(EpisodeBgmSpec.safeParse(b).success).toBe(false)
    }
    for (const o of invalid.invalidLocalizedOverlays) {
      expect(LocalizedEpisodeOverlay.safeParse(o).success).toBe(false)
    }
  })
})
