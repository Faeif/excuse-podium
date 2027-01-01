import { sceneSoundOf } from '@ep/assets'
import type {
  SoloBeat,
  StageCut,
  StagedEffect,
  StageEffectId,
  StageMood,
  StageMusic,
  StageShot,
} from '@ep/contracts'
import { isStrong } from './catalogue.ts'

type Theme = Exclude<StageMusic, 'quiet'> | 'throne' | 'cozy'
const themeOf = (backdrop: string): Theme => {
  const raw = sceneSoundOf(backdrop)?.theme
  return raw && raw in PLANS ? (raw as Theme) : 'playful'
}

/** What the stage does while one line is said. */
export interface Direction {
  effects: readonly StagedEffect[]
  shots?: readonly StageShot[]
  cut?: StageCut
  /** The line opens a place: nobody stands in it yet, and its name is written over it. */
  opening?: 'stamp' | 'band'
}

type Feeling =
  'won' | 'caught' | 'rage' | 'laugh' | 'awkward' | 'flirt' | 'tense' | 'loud' | 'ask' | 'calm'

/** The last way of each feeling is mild enough to follow a strong one. */
const WAYS: Record<Feeling, readonly (readonly StageEffectId[])[]> = {
  won: [
    ['pop', 'aura', 'stars'],
    ['pop', 'hop', 'stars', 'flash'],
    ['wave', 'hop', 'stars'],
  ],
  caught: [
    ['pop', 'lunge', 'anger', 'shake'],
    ['pop', 'snap', 'lines', 'anger'],
    ['pop', 'hop', 'anger'],
  ],
  rage: [
    ['pop', 'lunge', 'anger'],
    ['pop', 'snap', 'lines', 'bang'],
    ['tremble', 'shake', 'anger'],
    ['pop', 'push', 'anger'],
  ],
  laugh: [
    ['wave', 'hop', 'combo'],
    ['wave', 'hop', 'storm'],
    ['wave', 'hop', 'comments'],
    ['wave', 'hop', 'laugh'],
  ],
  awkward: [
    ['tilt', 'sweat'],
    ['whisper', 'fear', 'sweat'],
  ],
  flirt: [
    ['wave', 'love', 'push'],
    ['hop', 'love'],
  ],
  tense: [
    ['push', 'bars'],
    ['spot', 'push'],
  ],
  loud: [
    ['pop', 'hop', 'bang'],
    ['hop', 'bang'],
  ],
  ask: [['tilt', 'ask'], ['ask']],
  calm: [[], ['push'], []],
}

const PLANS: Record<Theme, readonly (readonly StageShot[])[]> = {
  playful: [['manga'], ['pan', 'closer'], ['cuts', 'pull'], ['pull', 'pan']],
  tense: [
    ['closer', 'pull', 'shade'],
    ['cuts', 'closer'],
    ['rise', 'closer'],
  ],
  romantic: [
    ['blur', 'pan'],
    ['rise', 'pan'],
    ['pull', 'closer'],
  ],
  chill: [
    ['blur', 'pull'],
    ['pan', 'closer'],
    ['rise', 'pan'],
  ],
  epic: [
    ['rise', 'pull'],
    ['cuts', 'pull'],
    ['pan', 'rise', 'closer'],
  ],
  spooky: [
    ['blur', 'hand', 'shade'],
    ['pan', 'hand', 'shade'],
    ['closer', 'hand'],
  ],
  sad: [
    ['blur', 'pull'],
    ['drop', 'closer'],
  ],
  mystery: [
    ['closer', 'pan'],
    ['sway', 'closer'],
    ['rise', 'cuts'],
  ],
  action: [['whip', 'closer'], ['cuts', 'whip'], ['manga']],
  triumph: [
    ['rise', 'pull'],
    ['drop', 'pull'],
  ],
  festival: [['whip', 'pull'], ['manga'], ['sway', 'pull']],
  lullaby: [
    ['blur', 'sway'],
    ['sway', 'closer'],
  ],
  jazz: [
    ['pan', 'sway'],
    ['blur', 'closer'],
  ],
  detective: [
    ['closer', 'shade'],
    ['pan', 'closer'],
  ],
  dreamy: [
    ['blur', 'rise'],
    ['sway', 'pull'],
  ],
  chase: [
    ['whip', 'hand'],
    ['cuts', 'whip'],
  ],
  throne: [
    ['rise', 'pull'],
    ['cuts', 'closer'],
    ['pan', 'rise', 'closer'],
  ],
  cozy: [
    ['blur', 'pull'],
    ['pan', 'closer'],
    ['sway', 'pull'],
  ],
}

const CUTS: Record<Theme, readonly StageCut[]> = {
  playful: ['wipe', 'curtain', 'iris'],
  tense: ['black', 'blinds'],
  romantic: ['black', 'iris'],
  chill: ['black', 'page'],
  epic: ['curtain', 'doors'],
  spooky: ['black', 'static'],
  sad: ['black'],
  mystery: ['blinds', 'black'],
  action: ['wipe', 'white'],
  triumph: ['curtain', 'white'],
  festival: ['curtain', 'iris'],
  lullaby: ['black', 'page'],
  jazz: ['curtain', 'black'],
  detective: ['blinds', 'black'],
  dreamy: ['iris', 'white'],
  chase: ['wipe', 'white'],
  throne: ['curtain', 'doors'],
  cozy: ['black', 'page'],
}

const LETTERS_PER_SHOT = 60

/** The same line is always played the same way, and different lines differ. */
function pick<T>(from: readonly T[], line: string): T {
  let sum = 0
  for (const letter of line) sum = (sum * 31 + (letter.codePointAt(0) ?? 0)) % 9973
  return from[sum % from.length] as T
}

function feelingOf({ say, pose }: SoloBeat, theme: Theme): Feeling {
  if (pose === 'shocked-rage') return 'rage'
  if (pose === 'facepalm-done') return 'awkward'
  if (pose === 'roast-laugh') return theme === 'romantic' ? 'flirt' : 'laugh'
  if (/…|\.\.\./.test(say)) return 'tense'
  if (say.includes('!')) return 'loud'
  return say.includes('?') ? 'ask' : 'calm'
}

function open(line: string, theme: Theme): Direction {
  const plans = PLANS[theme] ?? PLANS.playful
  const cuts = CUTS[theme] ?? CUTS.playful
  const shots = pick(plans, line)
  const isQuiet =
    theme === 'spooky' || theme === 'tense' || theme === 'romantic' || theme === 'cozy'
  return {
    effects: theme === 'spooky' ? [{ id: 'flicker' }] : [],
    shots: shots.slice(0, Math.max(1, Math.ceil(line.length / LETTERS_PER_SHOT))),
    cut: pick(cuts, line),
    opening: isQuiet ? 'stamp' : 'band',
  }
}

/** Directs a turn from what its lines already say. What the creator chose for a line comes first. */
export function direct(beats: readonly SoloBeat[], verdict?: { believed: boolean }): Direction[] {
  let wasStrong = false
  const firstReply = verdict ? beats.findIndex(({ who }) => who !== undefined && who !== 'you') : -1
  const fromWords = (beat: SoloBeat, index: number): Direction => {
    const { who, say, place } = beat
    const theme = themeOf(place.backdrop)
    const opens = who === undefined && beats[index - 1]?.place.name !== place.name
    if (opens) return open(say, theme)
    if (who === undefined || who === 'you') return { effects: [] }
    const told = index === firstReply ? (verdict?.believed ? 'won' : 'caught') : null
    const ways = WAYS[told ?? feelingOf(beat, theme)].map((ids) => ids.map((id) => ({ id })))
    const wanted = pick(ways, say)
    // What the writer chose for the next line keeps its punch.
    const hasStrongNeighbour = wasStrong || isStrong(beats[index + 1]?.stage?.effects ?? [])
    return { effects: hasStrongNeighbour && isStrong(wanted) ? (ways.at(-1) ?? []) : wanted }
  }
  return beats.map((beat, index) => {
    const { effects, shots, cut, moves } = beat.stage ?? {}
    const { opening, ...chosen } = fromWords(beat, index)
    const direction: Direction = {
      ...chosen,
      // An opening shows an empty place, so somebody who moves would not be seen.
      ...(opening && !moves && { opening }),
      ...(effects && { effects }),
      ...(shots && { shots }),
      ...(cut && { cut }),
    }
    // Lines that are not spoken by the cast leave the last feeling standing.
    if (direction.opening || direction.effects.length > 0 || (beat.who && beat.who !== 'you'))
      wasStrong = isStrong(direction.effects)
    return direction
  })
}

/** Music and mood stay from the line that sets them until the place changes. */
export function heldAt<Key extends 'music' | 'mood'>(
  beats: readonly SoloBeat[],
  at: number,
  key: Key,
  before?: Held,
): NonNullable<SoloBeat['stage']>[Key] {
  const last = Math.min(at, beats.length - 1)
  const here = beats[last]?.place.name
  for (let i = last; i >= 0; i--) {
    const beat = beats[i]
    if (beat?.place.name !== here) return undefined
    if (beat?.stage?.[key]) return beat.stage[key]
  }
  return before?.place === here ? before?.[key] : undefined
}
export interface Held {
  place: string | undefined
  music?: StageMusic | undefined
  mood?: StageMood | undefined
}
