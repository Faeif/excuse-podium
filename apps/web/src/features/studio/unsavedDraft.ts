import { CreatedStory, type SavedStory } from '@ep/contracts'
import { z } from 'zod'
import { versionOf } from '../create/madeStories.ts'
import type { Opening } from './useStudio.ts'

const KEY = 'ep.studio.v1'
const keyFor = (id: string | null) => (id ? `${KEY}.${id}` : KEY)
const Unsaved = z.object({ version: z.string().nullable(), story: CreatedStory })

function read<T>(key: string, schema: z.ZodType<T>): T | null {
  try {
    const kept = schema.safeParse(JSON.parse(localStorage.getItem(key) ?? 'null'))
    return kept.success ? kept.data : null
  } catch {
    return null
  }
}

/** The new story somebody was writing on this device, before it had an address. */
export const readLocalDraft = () => read(KEY, CreatedStory)

/** A copy on this device of what is not saved yet. Says whether the device keeps it. */
export function keepDraft(id: string | null, story: CreatedStory | null): boolean {
  try {
    const kept = id ? { version: versionOf(id), story } : story
    if (story) localStorage.setItem(keyFor(id), JSON.stringify(kept))
    else localStorage.removeItem(keyFor(id))
    return true
  } catch {
    return false
  }
}

/** Goes on with what was not saved the last time, unless the story has moved on since. */
export function withUnsaved(saved: SavedStory): Opening {
  const left = read(keyFor(saved.id), Unsaved)
  if (!left) return { story: saved.draft, saved }
  if (left.version === versionOf(saved.id)) return { story: left.story, saved }
  keepDraft(saved.id, null)
  return { story: saved.draft, saved, before: left.story }
}
