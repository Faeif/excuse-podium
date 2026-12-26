import { PAST_LIMITS } from '@ep/contracts'
import { z } from 'zod'

const KEY = 'ep.said.v1'
/** Shorter answers make no memory worth bringing up. */
const MIN_CHARS = 14
const KEPT = 12

const Said = z.array(z.object({ story: z.string(), say: z.string() })).catch([])

function readSaid() {
  try {
    return Said.parse(JSON.parse(localStorage.getItem(KEY) ?? '[]'))
  } catch {
    return []
  }
}

/** Keeps the latest excuse of every story on this device. */
export function rememberSaid(story: string, text: string): void {
  const say = text.replace(/\s+/g, ' ').trim().slice(0, PAST_LIMITS.chars)
  if (say.length < MIN_CHARS) return
  const others = readSaid().filter((entry) => entry.story !== story)
  try {
    localStorage.setItem(KEY, JSON.stringify([{ story, say }, ...others].slice(0, KEPT)))
  } catch {
    // Private browsing: a story that asks for the past uses its own words instead.
  }
}

/** The latest excuses from other stories. */
export const saidElsewhere = (story: string): string[] =>
  readSaid()
    .filter((entry) => entry.story !== story)
    .slice(0, PAST_LIMITS.excuses)
    .map(({ say }) => say)
