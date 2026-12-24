import { CREATED_STORY_LIMITS as LIMITS, type StoryLine, StoryLines } from '@ep/contracts'
import { pasteLines, removeLines, stageLines } from '@ep/contracts/story-edit'
import { useState } from 'react'
import { chosenLine, type Studio } from './studioContext.ts'

// Kept on this device rather than in the page, so lines can go from one story to another.
const KEY = 'ep.studio.copied.v1'

function readCopied(): StoryLine[] {
  try {
    const parsed = StoryLines.safeParse(JSON.parse(localStorage.getItem(KEY) ?? '[]'))
    return parsed.success ? parsed.data : []
  } catch {
    return []
  }
}

/** What can be done to the ticked lines, or to the one being worked on when none is ticked. */
export function useLineTools(studio: Pick<Studio, 'story' | 'edit' | 'spot' | 'goTo'>) {
  const { edit, goTo, spot } = studio
  const { part, id, lines, at } = chosenLine(studio)
  const [copied, setCopied] = useState(readCopied)
  const picked = spot.picked.filter((index) => index < lines.length).toSorted((a, b) => a - b)
  const target = picked.length > 0 ? picked : lines.length > 0 ? [at] : []
  const chosen = target.flatMap((index) => lines[index] ?? [])
  const room = LIMITS.lines - lines.length

  const insert = (added: readonly StoryLine[], after: number) => {
    const count = Math.min(room, added.length)
    if (count <= 0) return
    edit(pasteLines(part, id, after, added))
    goTo({
      line: after + 1,
      picked: count > 1 ? Array.from({ length: count }, (_, i) => after + 1 + i) : [],
    })
  }
  const copy = () => {
    if (chosen.length === 0) return
    setCopied(chosen)
    try {
      localStorage.setItem(KEY, JSON.stringify(chosen))
    } catch {
      // A full or closed store only means that another story cannot paste them.
    }
  }
  const remove = () => {
    edit(removeLines(part, id, target))
    goTo({ picked: [], line: Math.max(0, (target[0] ?? 0) - 1) })
  }
  const staging = copied[0]?.stage
  return {
    picked,
    copied: copied.length,
    /** How many of the copied lines still fit. */
    fits: Math.max(0, Math.min(room, copied.length)),
    copy,
    cut: () => {
      copy()
      remove()
    },
    remove,
    // Another tab may have copied something since.
    paste: () => insert(readCopied().length > 0 ? readCopied() : copied, target.at(-1) ?? -1),
    duplicate: () => insert(chosen, target.at(-1) ?? -1),
    pasteStaging: staging ? () => edit(stageLines(part, id, target, staging)) : null,
    /** Ticks one line, or all of them up to it. */
    pick: (index: number, isRange: boolean) => {
      const from = spot.picked.at(-1)
      if (isRange && from !== undefined) {
        const [low, high] = [Math.min(from, index), Math.max(from, index)]
        const range = Array.from({ length: high - low + 1 }, (_, i) => low + i)
        return goTo({ picked: [...new Set([...spot.picked, ...range])] })
      }
      goTo({
        picked: spot.picked.includes(index)
          ? spot.picked.filter((other) => other !== index)
          : [...spot.picked, index],
      })
    },
    clear: () => goTo({ picked: [] }),
  }
}
export type LineTools = ReturnType<typeof useLineTools>
