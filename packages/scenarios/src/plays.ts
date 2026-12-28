import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CreatedStory, cleanSingleLineText, LOCALES, type Locale, Slug } from '@ep/contracts'
import { z } from 'zod'
import { inLanguage } from './cases.ts'

const PLAYS_DIR = fileURLToPath(new URL('../catalog/plays', import.meta.url))
const PLAY_ID = /^[a-z0-9-]+$/

export const Extras = z.object({
  /** What the story's page says about an ending nobody has found yet. */
  hints: z.record(Slug, cleanSingleLineText(4, 140)),
  /** What makes somebody want the next story, and which one that is. */
  leadsTo: z.object({ id: Slug, line: cleanSingleLineText(4, 160) }).strict(),
})
export type WrittenPlay = z.infer<typeof Extras> & { story: CreatedStory }

const known = new Map<string, WrittenPlay | null>()

function readPlay(id: string, locale: Locale): WrittenPlay | null {
  const path = join(PLAYS_DIR, `${id}.json`)
  if (!PLAY_ID.test(id) || !existsSync(path)) return null
  const { hints, leadsTo, ...file } = JSON.parse(readFileSync(path, 'utf8'))
  const extras = Extras.parse(inLanguage({ hints, leadsTo }, locale))
  const story = CreatedStory.parse({ ...(inLanguage(file, locale) as object), locale })
  return { ...extras, story }
}

/** A story of the catalogue written out in the creators' format: scenes, things, ways and endings of its own. */
export function getPlay(id: string, locale: Locale): WrittenPlay | null {
  const key = `${locale}:${id}`
  const loaded = known.get(key)
  if (loaded !== undefined) return loaded
  const play = readPlay(id, locale)
  known.set(key, play)
  return play
}

export const playIds = (): string[] =>
  existsSync(PLAYS_DIR)
    ? readdirSync(PLAYS_DIR)
        .filter((file) => file.endsWith('.json'))
        .map((file) => file.replace(/\.json$/, ''))
        .sort()
    : []

/** Both languages of a play, for the pages that show either. */
export function playInBoth(id: string): Record<Locale, WrittenPlay> | null {
  const [th, en] = LOCALES.map((locale) => getPlay(id, locale))
  return th && en ? { th, en } : null
}
