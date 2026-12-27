import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { loadAllCatalogEpisodes } from './catalog.ts'
import { loadScenarios } from './index.ts'
import { getSoloStory } from './soloStory.ts'

const mainStages = loadScenarios().stages.map(({ spec }) => spec)
const allIds = [...loadAllCatalogEpisodes().map(({ id }) => id), ...mainStages.map(({ id }) => id)]

test.each(mainStages)('main stage $id can be played alone', ({ id }) => {
  expect(getSoloStory(id, 'th')?.cast.length).toBeGreaterThanOrEqual(3)
})

test('an episode that is not written for one player has no solo story', () => {
  expect(getSoloStory('no-such-episode', 'th')).toBeNull()
})

test('every written story has something to find and an old-lie setup in both languages', () => {
  const pictures = JSON.parse(
    readFileSync(new URL('../../assets/manifest.json', import.meta.url), 'utf8'),
  ) as object
  expect(allIds).toHaveLength(105)
  for (const id of allIds) {
    const [th, en] = (['th', 'en'] as const).map((locale) => {
      const story = getSoloStory(id, locale)
      expect(story?.oldLies?.length ?? 0, `${id} (${locale}) oldLies`).toBeGreaterThanOrEqual(1)
      const { places = [] } = story ?? {}
      const things = places.flatMap(({ things = [] }) => things)
      const seen = new Set(things.map((thing) => thing.id))
      expect(seen.size, id).toBeGreaterThanOrEqual(2)
      expect(
        things.filter(({ asset, note, phone }) => !(note || phone) || !(asset in pictures)),
        id,
      ).toEqual([])
      return things
    })
    expect(th?.map(({ id, asset, x, y, size }) => ({ id, asset, x, y, size }))).toEqual(
      en?.map(({ id, asset, x, y, size }) => ({ id, asset, x, y, size })),
    )
    expect(JSON.stringify(en), id).not.toMatch(/[\u0E01-\u0E3A\u0E40-\u0E4E]/)
  }
})
