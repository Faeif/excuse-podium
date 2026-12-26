import { type AirId, sceneSoundOf } from '@ep/assets'
import type { SoloBeat } from '@ep/contracts'
import type { VoiceRoom } from '../../sfx/voiceRoom.ts'
import { standingAt } from '../../stage/effects/moves.ts'
import type { OnStage } from '../../stage/standing.ts'

const WALLS: Partial<Record<AirId, VoiceRoom>> = { room: 'small', arena: 'large', eerie: 'large' }
/** The stage counts places in percent of its width; enough to tell sides apart, both ears still hear. */
const PAN_PER_PLACE = 0.01

/** Where a line is heard from. The storyteller stands next to you, not in the scene. */
export function heardFrom(
  present: readonly OnStage[],
  line: SoloBeat | undefined,
): { room: VoiceRoom | undefined; pan: number } {
  const through = line?.stage?.voice?.through
  if (!line?.who || !present.some(({ id }) => id === line.who)) return { room: through, pan: 0 }
  const air = sceneSoundOf(line.place.backdrop)?.air
  return {
    room: through ?? (air && WALLS[air]),
    pan: standingAt(line.who, present, line.who).x * PAN_PER_PLACE,
  }
}
