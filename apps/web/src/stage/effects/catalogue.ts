import type { Cue } from '../../sfx/sfx.ts'

/** Effects on different layers play together; on one layer the last one wins. */
type Layer = 'words' | 'cast' | 'camera' | 'light' | 'screen' | 'marks' | 'crowd'

interface EffectInfo {
  layer: Layer
  /** Too much twice in a row. */
  strong?: true
  cue?: Cue
}

/** One entry is one effect. What it does on stage is in `perform.ts`, and the types keep the two in step. */
export const EFFECTS = {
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
} as const satisfies Record<string, EffectInfo>
export type EffectId = keyof typeof EFFECTS

/** How the camera tells of a place while nobody stands in it. */
export const SHOTS = [
  'pan',
  'pull',
  'closer',
  'rise',
  'cuts',
  'blur',
  'hand',
  'manga',
  'shade',
] as const
export type ShotId = (typeof SHOTS)[number]

/** What hides the jump from one place to the next. */
export type CutId = 'black' | 'curtain' | 'wipe'

const info = (id: EffectId): EffectInfo => EFFECTS[id]
export const isStrong = (effects: readonly EffectId[]) => effects.some((id) => info(id).strong)
export const cueOf = (id: EffectId) => info(id).cue
export const layerOf = (id: EffectId) => info(id).layer
