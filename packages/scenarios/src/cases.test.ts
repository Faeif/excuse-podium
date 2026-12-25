import { readFileSync } from 'node:fs'
import {
  CasePoster,
  coverOf,
  findStoryProblems,
  LOCALES,
  picturesOnPhone,
  playMinutes,
  thingsIn,
  unreachedEndings,
} from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import { caseIds, casePosters, getCase } from './cases.ts'
import { createdSoloStory } from './soloStory.ts'

const pictures = JSON.parse(
  readFileSync(new URL('../../assets/manifest.json', import.meta.url), 'utf8'),
) as object
const hasPicture = (id: string) => id in pictures

const THAI = /[ก-ฮะ-๎]/
const all = caseIds().flatMap((id) => LOCALES.map((locale) => ({ id, locale })))

test('there are cases, and nothing outside their folder can be read', () => {
  expect(caseIds().length).toBeGreaterThanOrEqual(3)
  expect(getCase('case-../../package', 'th')).toBeNull()
  expect(getCase('s01-summoned-rider-hero', 'th')).toBeNull()
})

describe.each(all)('$id in $locale', ({ id, locale }) => {
  const story = getCase(id, locale)
  if (!story) throw new Error(`${id} is missing`)

  test('can be played to every one of its endings', () => {
    expect(findStoryProblems(story)).toEqual([])
    expect(unreachedEndings(story)).toEqual([])
    expect(playMinutes(createdSoloStory(story))).toBeGreaterThan(0)
  })

  test('shows only pictures the game has, and is all in one language', () => {
    const phones = thingsIn(story).flatMap(({ phone }) => (phone ? picturesOnPhone(phone) : []))
    const shown = [
      ...story.cast.map(({ portrait }) => portrait),
      ...story.scenes.map(({ backdrop }) => backdrop),
      ...story.endings.flatMap(({ backdrop }) => backdrop ?? []),
      ...thingsIn(story).map(({ asset }) => asset),
      ...phones,
      coverOf(story).backdrop,
    ]
    expect(shown.filter((id) => !hasPicture(id))).toEqual([])
    if (locale === 'en') expect(JSON.stringify(story)).not.toMatch(THAI)
  })

  test('has enough to find, and its page gives none of it away', () => {
    expect(thingsIn(story).filter(({ note, phone }) => note || phone).length).toBeGreaterThan(4)
    const poster = CasePoster.parse(casePosters(locale).find((shown) => shown.id === id))
    const told = JSON.stringify(poster)
    for (const { secret } of story.cast) if (secret) expect(told).not.toContain(secret)
  })
})
