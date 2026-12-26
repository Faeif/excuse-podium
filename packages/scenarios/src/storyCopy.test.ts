import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  advanceStory,
  CreatedStory,
  compileCreatedStory,
  findStoryProblems,
  LOCALES,
  startStory,
} from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import { loadAllCatalogEpisodes, SCENARIOS_DIR } from './index.ts'
import { playIds } from './plays.ts'
import { loadStageSoloStory } from './soloStory.ts'
import { copyWrittenStory } from './storyCopy.ts'

const stages = readdirSync(join(SCENARIOS_DIR, 'stages')).filter((id) => loadStageSoloStory(id))
const ids = [...stages, ...loadAllCatalogEpisodes().map(({ id }) => id)]

describe('starting from a story that already exists', () => {
  test('covers all of them', () => expect(ids).toHaveLength(105))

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
    const id = ids.find((one) => !playIds().includes(one)) as string
    const copy = CreatedStory.parse(copyWrittenStory(id, 'th'))
    const story = compileCreatedStory(copy)
    const wanted = copy.endings[0]?.when?.picked ?? []
    const helper = wanted.find((id) => id.endsWith('-agrees'))?.replace('-agrees', '')
    let state = startStory(story)
    for (let steps = 0; steps < 60; steps++) {
      const node = story.nodes.find(({ id }) => id === state.nodeId)
      if (node?.kind === 'ending') break
      if (node?.kind === 'scene') {
        state = advanceStory(story, state, { kind: 'next' })
        continue
      }
      const scene = copy.scenes.find(({ id }) => `q-${id}` === state.nodeId)
      const options = scene?.after.kind === 'ask' ? scene.after.options : []
      const right = options.findIndex(({ id }) => wanted.includes(id) || id === `see-${helper}`)
      state = advanceStory(story, state, { kind: 'choice', option: Math.max(0, right) })
    }
    expect(state.nodeId).toBe('e-secret')
  })
})
