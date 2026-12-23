import { type CatalogEpisode, checkStory, matchesLiveWord } from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import { loadAllCatalogEpisodes } from './catalog.ts'
import { getSoloStory, loadSoloScripts } from './soloStory.ts'

const written = loadAllCatalogEpisodes().filter(({ id, seasonId }) => loadSoloScripts(seasonId)[id])

const answersOf = (episode: CatalogEpisode) =>
  episode.chapters.flatMap(({ choices }) => choices.map(({ id }) => id))

describe.each(written.map((episode) => [episode.id, episode] as const))('%s', (id, episode) => {
  const { seasonId } = episode
  const script = loadSoloScripts(seasonId)[id]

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
    expect(Object.keys(script?.reactions ?? {}).sort()).toEqual(answersOf(episode).sort())
  })
})

test('an episode that is not written for one player has no solo story', () => {
  expect(getSoloStory('no-such-episode', 'th')).toBeNull()
})
