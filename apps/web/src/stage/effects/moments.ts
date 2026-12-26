import type { StagedEffect, StagedSound } from '@ep/contracts'
import { createContext, useContext } from 'react'

export interface Moment {
  effects?: readonly StagedEffect[]
  sounds?: readonly StagedSound[]
  /** Milliseconds on and off, for phones that can. */
  buzz?: number | number[]
}

/** What the stage does at once when the player acts, before the story has an answer. */
const moments = {
  plain: { sounds: [{ id: 'plop' }], buzz: 10 },
  sweet: {
    effects: [{ id: 'love', power: 'soft' }],
    sounds: [{ id: 'chime', power: 'soft' }],
    buzz: 10,
  },
  playful: { effects: [{ id: 'notes' }], sounds: [{ id: 'plop' }], buzz: 10 },
  risky: {
    effects: [{ id: 'pulse' }],
    sounds: [{ id: 'drumroll', power: 'soft' }],
    buzz: [30, 40, 30],
  },
  bold: {
    effects: [{ id: 'lines', power: 'soft' }],
    sounds: [{ id: 'sword', power: 'soft' }],
    buzz: 25,
  },
  honest: {
    effects: [{ id: 'spot', power: 'soft' }],
    sounds: [{ id: 'chime', power: 'soft' }],
    buzz: 15,
  },
  kind: {
    effects: [{ id: 'love', power: 'soft' }],
    sounds: [{ id: 'chime', power: 'soft' }],
    buzz: 10,
  },
  dodge: {
    effects: [{ id: 'tilt', power: 'soft' }],
    sounds: [{ id: 'zip', power: 'soft' }],
    buzz: 10,
  },
  blame: { effects: [{ id: 'snap' }], sounds: [{ id: 'gasp', power: 'soft' }], buzz: 25 },
  bluff: {
    effects: [{ id: 'spot' }],
    sounds: [{ id: 'fanfare', power: 'soft' }],
    buzz: 15,
  },
  sneaky: {
    effects: [{ id: 'whisper' }],
    sounds: [{ id: 'steps', power: 'soft' }],
    buzz: [10, 30, 10],
  },
  silent: {
    effects: [{ id: 'freeze', power: 'soft' }],
    sounds: [{ id: 'clock', power: 'soft' }],
    buzz: 10,
  },
  said: { effects: [{ id: 'push' }], sounds: [{ id: 'zip', power: 'soft' }], buzz: 15 },
  shown: { effects: [{ id: 'flash', power: 'soft' }], sounds: [{ id: 'paper' }], buzz: 10 },
  waiting: {
    effects: [{ id: 'pulse', power: 'soft' }],
    sounds: [{ id: 'clock', power: 'soft' }],
  },
  believed: {
    effects: [{ id: 'fireworks', power: 'soft' }],
    sounds: [{ id: 'correct' }],
    buzz: [20, 30, 60],
  },
  doubted: {
    effects: [{ id: 'shake', power: 'soft' }],
    sounds: [{ id: 'buzzer', power: 'soft' }, { id: 'gasp' }],
    buzz: 120,
  },
  arranged: { effects: [{ id: 'spot' }], sounds: [{ id: 'chime', power: 'soft' }] },
  got: { effects: [{ id: 'stars', power: 'soft' }], sounds: [{ id: 'chime' }], buzz: 20 },
  paid: { effects: [{ id: 'coins', power: 'soft' }], sounds: [{ id: 'cash' }], buzz: 20 },
  noted: { sounds: [{ id: 'typing', power: 'soft' }] },
  reached: {
    effects: [{ id: 'beams' }],
    sounds: [{ id: 'fanfare', power: 'soft' }],
    buzz: [30, 30, 90],
  },
  'ending-good': {
    effects: [{ id: 'fireworks' }, { id: 'beams' }],
    sounds: [{ id: 'stamp' }, { id: 'fanfare' }, { id: 'applause', power: 'soft' }],
    buzz: [40, 40, 120],
  },
  'ending-funny': {
    effects: [{ id: 'confetti' }, { id: 'notes' }],
    sounds: [{ id: 'stamp' }, { id: 'rimshot' }, { id: 'applause', power: 'soft' }],
    buzz: [40, 40, 40],
  },
  'ending-bad': {
    effects: [{ id: 'crack' }, { id: 'embers' }],
    sounds: [{ id: 'stamp' }, { id: 'trombone' }],
    buzz: 200,
  },
  'ending-secret': {
    effects: [{ id: 'beams' }, { id: 'petals' }],
    sounds: [{ id: 'stamp' }, { id: 'magic' }, { id: 'applause', power: 'soft' }],
    buzz: [20, 60, 20, 60, 140],
  },
} satisfies Record<string, Moment>
export type MomentId = keyof typeof moments
export const MOMENTS: Record<MomentId, Moment> = moments

/** Without a stage around it, nothing happens. */
export const StageMoments = createContext<(id: MomentId) => void>(() => undefined)
export const useMoment = () => useContext(StageMoments)
