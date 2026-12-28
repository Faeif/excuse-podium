import type { CreatedStory } from '@ep/contracts'
import type { Edit } from '@ep/contracts/story-edit'
import { createContext, useContext } from 'react'
import type { EffectEnd } from '../../stage/effects/OwnEffects.tsx'
import type { useLibrary } from '../library/libraryApi.ts'
import type { LineTools } from './useLineTools.ts'

export const STUDIO_TABS = [
  'chat',
  'scenes',
  'cast',
  'items',
  'meters',
  'endings',
  'rules',
  'cover',
] as const
export type StudioTab = (typeof STUDIO_TABS)[number]
export const DIRECT_PARTS = ['voice', 'stand', 'effects', 'air', 'camera', 'moves'] as const
export type DirectPart = (typeof DIRECT_PARTS)[number]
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
  /** The thing in the scene that is being placed. Empty for none. */
  thing: string
  /** What somebody hands over, which lies in no scene. Empty for none. */
  item: string
  /** The part of its staging the panel shows, instead of what is said. */
  directing: DirectPart | null
  /** Who is being moved. Empty until somebody is chosen. */
  mover: string
  /** The moment of the chosen line that is being worked on. */
  frame: number
  /** Another number plays the line. */
  replay: number
  /** Lines chosen to be copied, moved or removed together. */
  picked: readonly number[]
  /** The stage has the shape of a phone. */
  asPhone: boolean
  /** The map, or the stage with its timeline, takes the room of what is around it. */
  isWide: boolean
}

export interface Studio {
  story: CreatedStory
  /** Changes with the same `field` in a row are undone together. */
  edit: (change: Edit, field?: string) => void
  spot: Spot
  goTo: (spot: Partial<Omit<Spot, 'hand'>>) => void
  lineTools: LineTools
  /** Why effects of the story's own stopped the last time they played. */
  brokenEffects: Readonly<Record<string, string>>
  onEffectEnd: EffectEnd
  /** Hands the chat something to do. Null where there is no AI to ask. */
  askAi: ((text: string) => void) | null
  /** Plays a later part as somebody who ended the one before this way. */
  tryOpening: (after?: string) => void
  /** The pictures they brought themselves. */
  library: ReturnType<typeof useLibrary>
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
    place: { name, backdrop, things: isEnding ? undefined : scene.things },
  }
}

export const moveTo = (from: Spot, to: Partial<Omit<Spot, 'hand'>>): Spot => {
  const differs = (key: 'tab' | 'scene' | 'ending' | 'line') =>
    to[key] !== undefined && to[key] !== from[key]
  const isOtherPart = differs('tab') || differs('scene') || differs('ending')
  const isOtherWork =
    differs('tab') || (to.directing !== undefined && to.directing !== from.directing)
  const isMapStill = !from.directing && !to.directing
  const spot = {
    ...from,
    ...(isOtherWork && !isMapStill && { isWide: false }),
    ...(differs('tab') && { directing: null }),
    ...((isOtherPart || differs('line')) && { frame: 0 }),
    ...(isOtherPart && { picked: [], thing: '' }),
    ...to,
  }
  return spot.tab === 'chat' ? spot : { ...spot, hand: spot.tab }
}
