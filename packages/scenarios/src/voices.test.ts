import { unquote } from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import { loadAllCatalogEpisodes } from './catalog.ts'
import { loadScenarios } from './index.ts'
import { getSoloStory } from './soloStory.ts'
import { loadStoryVoices } from './voices.ts'

const ids = [
  ...loadAllCatalogEpisodes().map(({ id }) => id),
  ...loadScenarios().stages.map(({ spec }) => spec.id),
]
const { portraits, narrator } = loadStoryVoices()

const MALE_WORDS = /ครับ|(?<![ก-๙])ผม(?=[ก-๙ ])/g
const FEMALE_WORDS = /ค่ะ|(?<![ก-๙])ดิฉัน/g
/** Characters quote other people now and then, so a stray word proves nothing. */
const CLEAR_LEAD = 3

describe.each(ids)('voices in %s', (id) => {
  const story = getSoloStory(id, 'th')
  const cast = story?.cast ?? []

  test('everyone, the narrator included, has a voice of their own', () => {
    const voices = cast.map(({ portrait = '', voice }) => portraits[voice ?? portrait]?.voice)
    expect(voices).not.toContain(undefined)
    expect(new Set([...voices, narrator]).size).toBe(cast.length + 1)
  })

  test('nobody talks like a man in a woman’s voice, or the other way round', () => {
    const wrong = cast.filter(({ id: who, portrait = '', voice }) => {
      const said = (story?.nodes ?? [])
        .flatMap((node) => (node.kind === 'scene' ? node.lines : []))
        .filter((line) => line.who === who)
        .map(({ say }) => say)
        .join(' ')
      const lead = (said.match(MALE_WORDS) ?? []).length - (said.match(FEMALE_WORDS) ?? []).length
      const gender = portraits[voice ?? portrait]?.gender
      return gender === 'male' ? lead <= -CLEAR_LEAD : lead >= CLEAR_LEAD
    })
    expect(wrong.map(({ name }) => name)).toEqual([])
  })
})

test('characters say their own words, and narration about them stands in brackets', () => {
  const narrated = ids.flatMap((id) =>
    (['th', 'en'] as const).flatMap((locale) => {
      const story = getSoloStory(id, locale)
      const lines = (story?.nodes ?? []).flatMap((node) =>
        node.kind === 'scene' ? node.lines : [],
      )
      const nameOf = (who?: string) => story?.cast.find(({ id }) => id === who)?.name ?? ''
      return lines.filter(({ who, say }) => unquote(say, nameOf(who)) !== null)
    }),
  )
  expect(narrated).toEqual([])
})
