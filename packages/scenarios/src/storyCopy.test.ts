import {
  advanceStory,
  CreatedStory,
  compileCreatedStory,
  findStoryProblems,
  LOCALES,
  startStory,
} from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import { loadAllCatalogEpisodes, loadScenarios } from './index.ts'
import { playIds } from './plays.ts'
import { copyWrittenStory } from './storyCopy.ts'
import { listUnchainedWorldIds } from './unchainedWorlds.ts'

const stages = loadScenarios().stages.map(({ spec }) => spec.id)
const unchainedIds = listUnchainedWorldIds()
const ids = [...stages, ...loadAllCatalogEpisodes().map(({ id }) => id), ...unchainedIds]

describe('starting from a story that already exists', () => {
  test('covers all of them', () => {
    expect(ids).toHaveLength(111 + unchainedIds.length)
    expect(unchainedIds.length).toBeGreaterThanOrEqual(12)
    expect(playIds()).toHaveLength(105)
  })

  test.each(LOCALES)('every one can be saved, changed and published (%s)', (locale) => {
    const broken = ids.flatMap((id) => {
      const parsed = CreatedStory.safeParse(copyWrittenStory(id, locale))
      if (!parsed.success)
        return [
          `${id}: ${parsed.error.issues.map(({ path, message }) => `${path.join('.')} ${message}`).join(', ')}`,
        ]
      return findStoryProblems(parsed.data).map(({ code, at }) => `${id}: ${code} ${at}`)
    })
    expect(broken).toEqual([])
  })

  test('the hidden ending still opens with the right answers', () => {
    const copy = CreatedStory.parse(copyWrittenStory('s10-pharmacy-awkward-cart', 'th'))
    const story = compileCreatedStory(copy)
    const secret = copy.endings.find(({ tone }) => tone === 'secret')
    expect(secret).toBeDefined()
    const wanted = new Set(secret?.when?.picked ?? [])
    const targetMeter = copy.meters[1]?.id
    let state = startStory(story)
    for (let steps = 0; steps < 80; steps++) {
      const node = story.nodes.find(({ id }) => id === state.nodeId)
      if (node?.kind === 'ending') break
      if (node?.kind === 'scene') {
        state = advanceStory(story, state, { kind: 'next' })
        continue
      }
      const scene = copy.scenes.find(({ id }) => `q-${id}` === state.nodeId)
      const options = scene?.after.kind === 'ask' ? scene.after.options : []
      const pick = options.findIndex(({ id }) => wanted.has(id))
      const raise =
        pick >= 0
          ? pick
          : options.findIndex(({ change }) =>
              Boolean(targetMeter && (change?.[targetMeter] ?? 0) > 0),
            )
      state = advanceStory(story, state, { kind: 'choice', option: Math.max(0, raise) })
    }
    expect(state.nodeId).toBe(`e-${secret?.id}`)
  })
})
