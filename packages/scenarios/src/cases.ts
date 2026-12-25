import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type CasePoster,
  CreatedStory,
  compileCreatedStory,
  coverOf,
  type Locale,
  playMinutes,
} from '@ep/contracts'

const CASES_DIR = fileURLToPath(new URL('../cases', import.meta.url))
const CASE_ID = /^case-[a-z0-9-]+$/

const isBilingual = (value: object): value is Record<Locale, unknown> =>
  Object.keys(value).length === 2 && 'th' in value && 'en' in value

/** Both languages stand next to each other in one file, so a clue can never be in only one of them. */
export function inLanguage(value: unknown, locale: Locale): unknown {
  if (Array.isArray(value)) return value.map((item) => inLanguage(item, locale))
  if (typeof value !== 'object' || value === null) return value
  if (isBilingual(value)) return value[locale]
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [key, inLanguage(inner, locale)]),
  )
}

const known = new Map<string, CreatedStory>()

/** A case of the game. It is written in the creators' format, so everything that plays or edits a story knows it. */
export function getCase(id: string, locale: Locale): CreatedStory | null {
  const key = `${locale}:${id}`
  const loaded = known.get(key)
  if (loaded) return loaded
  const path = join(CASES_DIR, `${id}.json`)
  if (!CASE_ID.test(id) || !existsSync(path)) return null
  const file = inLanguage(JSON.parse(readFileSync(path, 'utf8')), locale) as object
  const story = CreatedStory.parse({ ...file, locale })
  known.set(key, story)
  return story
}

export const caseIds = (): string[] =>
  readdirSync(CASES_DIR)
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.replace(/\.json$/, ''))
    .sort()

const posters = new Map<Locale, CasePoster[]>()

/** What the page of a case may show before anyone plays it: no secrets, no clues. */
export function casePosters(locale: Locale): CasePoster[] {
  const made = posters.get(locale)
  if (made) return made
  const all = caseIds().flatMap((id): CasePoster[] => {
    const story = getCase(id, locale)
    if (!story) return []
    const { title, tagline, synopsis = '', mood = null, cast, endings } = story
    return [
      {
        id,
        title,
        tagline,
        synopsis,
        mood,
        minutes: playMinutes(compileCreatedStory(story)),
        ...coverOf(story),
        cast: cast.map(({ id, name, portrait, about }) => ({ id, name, portrait, about })),
        endings: endings.length,
      },
    ]
  })
  posters.set(locale, all)
  return all
}
