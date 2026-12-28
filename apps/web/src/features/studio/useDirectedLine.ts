import type { SoloBeat } from '@ep/contracts'
import { useMemo } from 'react'
import { direct, heldAt } from '../../stage/effects/direct.ts'
import { standing } from '../../stage/standing.ts'
import { chosenLine, useStudioContext } from './studioContext.ts'

/** The chosen line and what the stage will do with it, chosen by the creator or not. */
export function useDirectedLine() {
  const { story, spot } = useStudioContext()
  return useMemo(() => {
    const chosen = chosenLine({ story, spot })
    const beats: SoloBeat[] = chosen.lines.map((line) => ({ ...line, place: chosen.place }))
    return {
      ...chosen,
      direction: direct(beats)[chosen.at] ?? { effects: [] },
      mood: heldAt(beats, chosen.at, 'mood'),
      present: standing(chosen.lines.slice(0, chosen.at + 1)),
    }
  }, [story, spot])
}
