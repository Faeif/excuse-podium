import { z } from 'zod'
import { cleanSingleLineText } from './player.ts'

// Published stories use these names, so one may be added but never taken away or renamed.
export const STAGE_EFFECTS = [
  'pop',
  'wave',
  'tremble',
  'whisper',
  'hop',
  'lunge',
  'fear',
  'knock',
  'aura',
  'push',
  'snap',
  'shake',
  'tilt',
  'spot',
  'flicker',
  'flash',
  'lines',
  'bars',
  'bang',
  'ask',
  'sweat',
  'anger',
  'love',
  'stars',
  'laugh',
  'comments',
  'storm',
  'combo',
] as const
export type StageEffectId = (typeof STAGE_EFFECTS)[number]

/** How the camera moves over the picture of the place. */
export const STAGE_SHOTS = [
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
export type StageShot = (typeof STAGE_SHOTS)[number]

/** What hides the jump from one place to the next. */
export const STAGE_CUTS = ['none', 'black', 'curtain', 'wipe'] as const
export type StageCut = (typeof STAGE_CUTS)[number]

export const STAGE_MUSIC = [
  'playful',
  'tense',
  'romantic',
  'chill',
  'epic',
  'spooky',
  'quiet',
] as const
export type StageMusic = (typeof STAGE_MUSIC)[number]

/** Another time, weather or memory of the same place. */
export const STAGE_MOODS = [
  'clear',
  'evening',
  'night',
  'dark',
  'rain',
  'fog',
  'memory',
  'dream',
] as const
export type StageMood = (typeof STAGE_MOODS)[number]

export const STAGING_LIMITS = { effects: 6, shots: 3, card: 80, minMs: 500, maxMs: 15_000 } as const

const StagedEffect = z
  .object({
    id: z.enum(STAGE_EFFECTS),
    /** When it starts, as a part of the line: 0 is the first letter, 1 the last. */
    at: z.number().min(0).max(1).optional(),
    power: z.enum(['soft', 'strong']).optional(),
  })
  .strict()
export type StagedEffect = z.infer<typeof StagedEffect>

/** What the stage does while one line is said. Whatever is left out, the stage chooses from the words. */
export const Staging = z
  .object({
    /** An empty list keeps the stage still on purpose. */
    effects: z.array(StagedEffect).max(STAGING_LIMITS.effects).optional(),
    shots: z.array(z.enum(STAGE_SHOTS)).min(1).max(STAGING_LIMITS.shots).optional(),
    cut: z.enum(STAGE_CUTS).optional(),
    /** Fills the screen before the line, such as "three hours later". */
    card: cleanSingleLineText(1, STAGING_LIMITS.card).optional(),
    /** Stays until the place changes or a later line says otherwise. */
    music: z.enum(STAGE_MUSIC).optional(),
    /** Stays like the music does. */
    mood: z.enum(STAGE_MOODS).optional(),
    /** The line stays at least this long. */
    ms: z.number().int().min(STAGING_LIMITS.minMs).max(STAGING_LIMITS.maxMs).optional(),
  })
  .strict()
export type Staging = z.infer<typeof Staging>
