import { Slug, SoloTurnResponse } from '@ep/contracts'
import { z } from 'zod'

export const SOLO_ENDINGS = 4

const SoloSave = z.object({
  endings: z.array(Slug).max(8),
  /** Where the player stopped, when the story is not finished. */
  turn: SoloTurnResponse.optional(),
  /** Whom they have met by then. */
  met: z.array(Slug).optional(),
})
export type SoloSave = z.infer<typeof SoloSave>

const storageKey = (id: string) => `ep.solo.v1.${id}`

export function readSoloSave(id: string): SoloSave {
  try {
    const saved = SoloSave.safeParse(JSON.parse(localStorage.getItem(storageKey(id)) ?? 'null'))
    return saved.success ? saved.data : { endings: [] }
  } catch {
    return { endings: [] }
  }
}

function writeSoloSave(id: string, save: SoloSave): void {
  try {
    localStorage.setItem(storageKey(id), JSON.stringify(save))
  } catch {
    // Private browsing or a full disk: the story still plays, it just cannot be resumed.
  }
}

/** Remembers the latest turn and says whether it reached an ending seen for the first time. */
export function saveSoloTurn(id: string, turn: SoloTurnResponse): boolean {
  const { endings, met = [] } = readSoloSave(id)
  if (turn.next.kind !== 'ending') {
    const spoke = turn.cast.filter((person) => turn.beats.some(({ who }) => who === person.id))
    writeSoloSave(id, { endings, turn, met: [...new Set([...met, ...spoke.map((p) => p.id)])] })
    return false
  }
  const isNew = !endings.includes(turn.next.id)
  writeSoloSave(id, { endings: isNew ? [...endings, turn.next.id] : endings })
  return isNew
}

/** Says whether any of these was not known on this device yet. */
export function addEndings(id: string, found: readonly string[]): boolean {
  const save = readSoloSave(id)
  const all = [...new Set([...save.endings, ...found])].slice(0, 8)
  if (all.length === save.endings.length) return false
  writeSoloSave(id, { ...save, endings: all })
  return true
}

/** Forgets the unfinished run but keeps every ending already found. */
export function dropSoloTurn(id: string): void {
  writeSoloSave(id, { endings: readSoloSave(id).endings })
}
