import type { SoloBeat } from '@ep/contracts'
import { type CutId, type EffectId, isStrong, type ShotId } from './catalogue.ts'

type Theme = 'playful' | 'tense' | 'romantic' | 'chill' | 'epic' | 'spooky'

/** What the stage does while one line is said. */
export interface Direction {
  effects: readonly EffectId[]
  /** Only for the line that opens a place. */
  opening?: { shots: readonly ShotId[]; cut: CutId; title: 'stamp' | 'band' }
}

type Feeling =
  'won' | 'caught' | 'rage' | 'laugh' | 'awkward' | 'flirt' | 'tense' | 'loud' | 'ask' | 'calm'

/** The last way of each feeling is mild enough to follow a strong one. */
const WAYS: Record<Feeling, readonly (readonly EffectId[])[]> = {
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

const PLANS: Record<Theme, readonly (readonly ShotId[])[]> = {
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
}

const CUTS: Record<Theme, readonly CutId[]> = {
  playful: ['wipe', 'curtain'],
  tense: ['black', 'wipe'],
  romantic: ['black'],
  chill: ['black', 'wipe'],
  epic: ['curtain', 'wipe'],
  spooky: ['black'],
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
  const shots = pick(PLANS[theme], line)
  const isQuiet = theme === 'spooky' || theme === 'tense' || theme === 'romantic'
  return {
    effects: theme === 'spooky' ? ['flicker'] : [],
    opening: {
      shots: shots.slice(0, Math.max(1, Math.ceil(line.length / LETTERS_PER_SHOT))),
      cut: pick(CUTS[theme], line),
      title: isQuiet ? 'stamp' : 'band',
    },
  }
}

/** Directs a turn from what its lines already say, so a story needs no stage directions of its own. */
export function direct(
  beats: readonly SoloBeat[],
  themeOf: (backdrop: string) => Theme,
  verdict?: { believed: boolean },
): Direction[] {
  let wasStrong = false
  const firstReply = verdict ? beats.findIndex(({ who }) => who !== undefined && who !== 'you') : -1
  return beats.map((beat, index) => {
    const theme = themeOf(beat.place.backdrop)
    if (beat.who === undefined && beats[index - 1]?.place.name !== beat.place.name) {
      wasStrong = false
      return open(beat.say, theme)
    }
    if (beat.who === undefined || beat.who === 'you') return { effects: [] }
    const told = index === firstReply ? (verdict?.believed ? 'won' : 'caught') : null
    const ways = WAYS[told ?? feelingOf(beat, theme)]
    const wanted = pick(ways, beat.say)
    const effects = wasStrong && isStrong(wanted) ? (ways.at(-1) ?? []) : wanted
    wasStrong = isStrong(effects)
    return { effects }
  })
}
