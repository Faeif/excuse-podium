import type { CreatedStory } from '@ep/contracts'
import type { Edit } from '@ep/contracts/story-edit'
import { createContext, useContext } from 'react'

export const STUDIO_TABS = ['chat', 'scenes', 'cast', 'meters', 'endings', 'rules'] as const
export type StudioTab = (typeof STUDIO_TABS)[number]
export type HandTab = Exclude<StudioTab, 'chat'>

/** What the creator is working on. The stage, the map and the panel all follow it. */
export interface Spot {
  tab: StudioTab
  /** The tab last worked in by hand, which the chat means by "only this". */
  hand: HandTab
  scene: string
  line: number
  cast: string
  ending: string
  /** The panel shows how the chosen line is staged, instead of what is said. */
  directing: boolean
}

interface Studio {
  story: CreatedStory
  /** Changes with the same `field` in a row are undone together. */
  edit: (change: Edit, field?: string) => void
  spot: Spot
  goTo: (spot: Partial<Omit<Spot, 'hand'>>) => void
}

export const StudioContext = createContext<Studio | null>(null)

export function useStudioContext(): Studio {
  const studio = useContext(StudioContext)
  if (!studio) throw new Error('outside the studio')
  return studio
}

/** The chosen items, or the first ones when undo took the chosen ones away. */
export function chosen({ story, spot }: Pick<Studio, 'story' | 'spot'>) {
  const pick = <T extends { id: string }>(list: readonly T[], id: string) =>
    list.find((item) => item.id === id) ?? (list[0] as T)
  const scene = pick(story.scenes, spot.scene)
  return {
    scene,
    line: Math.min(spot.line, scene.lines.length - 1),
    member: pick(story.cast, spot.cast),
    ending: pick(story.endings, spot.ending),
  }
}

/** The line being worked on: one of a scene, or one said before an ending. */
export function chosenLine(studio: Pick<Studio, 'story' | 'spot'>) {
  const { scene, ending } = chosen(studio)
  const isEnding = studio.spot.tab === 'endings'
  const { id, lines } = isEnding ? ending : scene
  const at = Math.max(0, Math.min(studio.spot.line, lines.length - 1))
  const backdrop = (isEnding && ending.backdrop) || scene.backdrop
  const name = (isEnding ? ending.title : scene.name) || studio.story.title
  return {
    part: isEnding ? ('ending' as const) : ('scene' as const),
    id,
    lines,
    at,
    line: lines[at],
    place: { name, backdrop },
  }
}

export const moveTo = (from: Spot, to: Partial<Omit<Spot, 'hand'>>): Spot => {
  const leaves = to.tab !== undefined && to.tab !== from.tab
  const spot = { ...from, ...(leaves && { directing: false }), ...to }
  return spot.tab === 'chat' ? spot : { ...spot, hand: spot.tab }
}
