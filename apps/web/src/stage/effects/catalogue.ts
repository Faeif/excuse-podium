import type { StagedEffect, StageEffectId } from '@ep/contracts'
import type { Cue } from '../../sfx/sfx.ts'

/** Effects on different layers play together; on one layer the last one wins. */
type Layer = 'words' | 'cast' | 'camera' | 'light' | 'screen' | 'marks' | 'crowd' | 'air'

interface EffectInfo {
  layer: Layer
  /** Too much twice in a row. */
  strong?: true
  cue?: Cue
}

/** What each effect does on stage is in `perform.ts`, and the types keep the two in step. */
export const EFFECTS: Record<StageEffectId, EffectInfo> = {
  pop: { layer: 'words' },
  wave: { layer: 'words' },
  tremble: { layer: 'words' },
  whisper: { layer: 'words' },
  hop: { layer: 'cast', cue: 'boing' },
  lunge: { layer: 'cast', strong: true, cue: 'boom' },
  fear: { layer: 'cast' },
  knock: { layer: 'cast', strong: true, cue: 'whoosh' },
  aura: { layer: 'cast', strong: true, cue: 'riser' },
  push: { layer: 'camera' },
  snap: { layer: 'camera', strong: true, cue: 'boom' },
  shake: { layer: 'camera', strong: true, cue: 'boom' },
  tilt: { layer: 'camera' },
  spot: { layer: 'light', cue: 'heartbeat' },
  flicker: { layer: 'light' },
  flash: { layer: 'light', strong: true },
  lines: { layer: 'screen', strong: true, cue: 'whoosh' },
  bars: { layer: 'screen' },
  bang: { layer: 'marks', cue: 'sting' },
  ask: { layer: 'marks' },
  sweat: { layer: 'marks' },
  anger: { layer: 'marks' },
  love: { layer: 'marks', cue: 'sparkle' },
  stars: { layer: 'marks', cue: 'sparkle' },
  laugh: { layer: 'marks' },
  comments: { layer: 'crowd' },
  storm: { layer: 'crowd', strong: true },
  combo: { layer: 'crowd', strong: true },
  confetti: { layer: 'air', cue: 'sparkle' },
  petals: { layer: 'air' },
  sparks: { layer: 'air', cue: 'sparkle' },
  smoke: { layer: 'air', cue: 'whoosh' },
  crack: { layer: 'screen', strong: true, cue: 'boom' },
  glitch: { layer: 'screen', strong: true },
  pulse: { layer: 'light', cue: 'heartbeat' },
  freeze: { layer: 'screen', strong: true, cue: 'boom' },
  rewind: { layer: 'screen', strong: true, cue: 'whoosh' },
  fireworks: { layer: 'air', strong: true, cue: 'sparkle' },
  beams: { layer: 'light' },
  coins: { layer: 'air', cue: 'sparkle' },
  notes: { layer: 'marks' },
  dizzy: { layer: 'marks' },
  sleepy: { layer: 'marks' },
  idea: { layer: 'marks', cue: 'sting' },
  embers: { layer: 'air' },
}

export const isStrong = (effects: readonly StagedEffect[]) =>
  effects.some(({ id, power }) => power === 'strong' || (EFFECTS[id].strong && power !== 'soft'))
export const cueOf = (id: StageEffectId) => EFFECTS[id].cue
export const layerOf = (id: StageEffectId) => EFFECTS[id].layer
