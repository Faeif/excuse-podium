import type { StagedEffect } from '@ep/contracts'

/** One tap for a whole feeling. Each is only a start, to be changed effect by effect. */
export const STAGE_SETS = {
  shock: [{ id: 'pop' }, { id: 'snap' }, { id: 'lines' }, { id: 'bang', at: 0.3 }],
  rage: [{ id: 'tremble' }, { id: 'lunge' }, { id: 'shake', at: 0.2 }, { id: 'anger', at: 0.2 }],
  funny: [{ id: 'wave' }, { id: 'hop' }, { id: 'combo', at: 0.5 }],
  shy: [{ id: 'whisper' }, { id: 'fear', power: 'soft' }, { id: 'love', at: 0.4 }],
  suspense: [{ id: 'bars' }, { id: 'push' }, { id: 'spot' }],
  sad: [{ id: 'whisper' }, { id: 'push', power: 'soft' }, { id: 'spot', power: 'soft' }],
  cool: [{ id: 'pop' }, { id: 'aura' }, { id: 'tilt' }, { id: 'stars', at: 0.4 }],
  creepy: [{ id: 'tremble' }, { id: 'flicker' }, { id: 'tilt' }, { id: 'sweat', at: 0.5 }],
} as const satisfies Record<string, readonly StagedEffect[]>
export type StageSetId = keyof typeof STAGE_SETS
