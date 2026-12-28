import { EXCLUDED_VOICE_IDS, NATIVE_EN_ACCENTS, unquote } from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import { loadAllCatalogEpisodes } from './catalog.ts'
import { loadScenarios } from './index.ts'
import { getSoloStory } from './soloStory.ts'
import { loadStoryVoices } from './voices.ts'

const ids = [
  ...loadAllCatalogEpisodes().map(({ id }) => id),
  ...loadScenarios().stages.map(({ spec }) => spec.id),
]
const { portraits, narrator, speakers } = loadStoryVoices()

const MALE_WORDS = /ครับ|(?<![ก-๙])ผม(?=[ก-๙ ])/g
const FEMALE_WORDS = /ค่ะ|(?<![ก-๙])ดิฉัน/g
/** Characters quote other people now and then, so a stray word proves nothing. */
const CLEAR_LEAD = 3

test('catalog contains zero excluded accent voices and every portrait resolves to native EN when playing in English', () => {
  expect(EXCLUDED_VOICE_IDS.has(narrator)).toBe(false)
  for (const [id, entry] of Object.entries(portraits)) {
    expect(EXCLUDED_VOICE_IDS.has(entry.voice), `${id} voice`).toBe(false)
    if (entry.enVoice) expect(EXCLUDED_VOICE_IDS.has(entry.enVoice), `${id} enVoice`).toBe(false)
    if (!NATIVE_EN_ACCENTS.has(entry.accent)) {
      expect(entry.enVoice, `${id} (${entry.accent}) needs native enVoice`).toBeDefined()
    }
  }
  const speakerIds = speakers.map(({ id }) => id)
  expect(new Set(speakerIds).size).toBe(speakerIds.length)
  for (const { id } of speakers) {
    expect(EXCLUDED_VOICE_IDS.has(id), `speaker ${id}`).toBe(false)
    expect(id).not.toBe(narrator)
  }
})

describe.each(ids)('voices in %s', (id) => {
  const story = getSoloStory(id, 'th')
  const cast = story?.cast ?? []

  test('everyone, the narrator included, has a unique voice in both th and en', () => {
    const thVoices = cast.map(({ portrait = '', voice }) => portraits[voice ?? portrait]?.voice)
    expect(thVoices).not.toContain(undefined)
    expect(new Set([...thVoices, narrator]).size).toBe(cast.length + 1)

    const enVoices = cast.map(({ portrait = '', voice }) => {
      const entry = portraits[voice ?? portrait]
      return entry?.enVoice ?? entry?.voice
    })
    expect(enVoices).not.toContain(undefined)
    expect(new Set([...enVoices, narrator]).size).toBe(cast.length + 1)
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
