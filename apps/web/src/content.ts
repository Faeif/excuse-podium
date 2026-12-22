import { DeckContent, type RoomSnapshot, StageContent, StageSpec } from '@ep/contracts'
import deckJson from '../../../packages/scenarios/deck/th.json' with { type: 'json' }

const specs = import.meta.glob('../../../packages/scenarios/stages/*/stage.json', {
  eager: true,
  import: 'default',
})
const texts = import.meta.glob('../../../packages/scenarios/stages/*/th.json', {
  eager: true,
  import: 'default',
})

export type StageView = { spec: StageSpec; text: StageContent }

export const gameDeck = DeckContent.parse(deckJson)
export const challengeDeck = gameDeck.challenges

const DEFAULT_STAGE_ID = 'classroom-r301'

export const stages: StageView[] = Object.entries(specs)
  .map(([path, raw]) => ({
    spec: StageSpec.parse(raw),
    text: StageContent.parse(texts[path.replace('stage.json', 'th.json')]),
  }))
  .sort((a, b) => {
    if (a.spec.id === DEFAULT_STAGE_ID) return -1
    if (b.spec.id === DEFAULT_STAGE_ID) return 1
    return a.spec.id.localeCompare(b.spec.id)
  })

export function situationText(
  room: Pick<RoomSnapshot, 'stageId' | 'situationId'>,
): string | undefined {
  if (!room.situationId) return undefined
  return stages.find((stage) => stage.spec.id === room.stageId)?.text.situations[room.situationId]
}

export function twistText(room: Pick<RoomSnapshot, 'twistId'>): string | undefined {
  return gameDeck.twists.find((twist) => twist.id === room.twistId)?.text
}
