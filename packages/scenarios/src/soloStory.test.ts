import { checkStory, matchesLiveWord, type SoloEpisode, type SoloScript } from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import { loadAllCatalogEpisodes } from './catalog.ts'
import { loadScenarios } from './index.ts'
import { getSoloStory, loadSoloScripts, loadStageSoloStory } from './soloStory.ts'

type Written = { episode: SoloEpisode; script: SoloScript }

const inCatalogue: Written[] = loadAllCatalogEpisodes().flatMap((episode) => {
  const script = loadSoloScripts(episode.seasonId)[episode.id]
  return script ? [{ episode, script }] : []
})
const mainStages = loadScenarios().stages.map(({ spec }) => spec)
const onMainStages: Written[] = mainStages.flatMap(({ id }) => loadStageSoloStory(id) ?? [])
const written = [...inCatalogue, ...onMainStages]

const answersOf = (episode: SoloEpisode) =>
  episode.chapters.flatMap(({ choices }) => choices.map(({ id }) => id))

describe.each(written.map((story) => [story.episode.id, story] as const))('%s', (id, story) => {
  const { episode, script } = story

  test('all four endings can be reached and nobody gets stuck', () => {
    const story = getSoloStory(id, 'th')
    if (!story) throw new Error('not compiled')
    const { errors, endings } = checkStory(story)
    expect(errors).toEqual([])
    expect(endings).toHaveLength(4)
    expect(getSoloStory(id, 'en')?.nodes).toHaveLength(story.nodes.length)
  })

  test.each(['th', 'en'] as const)('no mission word hides a banned word (%s)', (locale) => {
    const { must, banned } = getSoloStory(id, locale)?.words ?? { must: [], banned: [] }
    expect(must.filter((word) => banned.some((bad) => matchesLiveWord(word, bad)))).toEqual([])
  })

  test('someone reacts to every answer, and only to answers that exist', () => {
    expect(Object.keys(script.reactions).sort()).toEqual(answersOf(episode).sort())
  })
})

test.each(mainStages)('main stage $id can be played alone with its own cast', ({ id, cast }) => {
  const story = getSoloStory(id, 'th')
  expect(story?.cast.map((member) => member.portrait)).toEqual(
    cast.map(({ asset }) => `${asset}.neutral`),
  )
})

test('an episode that is not written for one player has no solo story', () => {
  expect(getSoloStory('no-such-episode', 'th')).toBeNull()
})
