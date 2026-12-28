import { z } from 'zod'
import { cleanSingleLineText } from './player.ts'
import { AssetId, Slug } from './scenario.ts'
import { CastPose } from './turn.ts'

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
  'confetti',
  'petals',
  'sparks',
  'smoke',
  'crack',
  'glitch',
  'pulse',
  'freeze',
  'rewind',
  'fireworks',
  'beams',
  'coins',
  'notes',
  'dizzy',
  'sleepy',
  'idea',
  'embers',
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
  'whip',
  'drop',
  'sway',
] as const
export type StageShot = (typeof STAGE_SHOTS)[number]

/** What hides the jump from one place to the next. */
export const STAGE_CUTS = [
  'none',
  'black',
  'curtain',
  'wipe',
  'iris',
  'blinds',
  'doors',
  'page',
  'white',
  'static',
] as const
export type StageCut = (typeof STAGE_CUTS)[number]

export const STAGE_MUSIC = [
  'playful',
  'tense',
  'romantic',
  'chill',
  'epic',
  'spooky',
  'quiet',
  'sad',
  'mystery',
  'action',
  'triumph',
  'festival',
  'lullaby',
  'jazz',
  'detective',
  'dreamy',
  'chase',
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
  'dawn',
  'snow',
  'storm',
  'neon',
  'alarm',
] as const
export type StageMood = (typeof STAGE_MOODS)[number]

/** What is heard besides voices and music. */
export const STAGE_SOUNDS = [
  'ring',
  'message',
  'shutter',
  'typing',
  'static',
  'knock',
  'door',
  'slam',
  'steps',
  'clock',
  'bell',
  'gong',
  'glass',
  'crash',
  'punch',
  'sword',
  'magic',
  'boom',
  'thunder',
  'wind',
  'splash',
  'bubbles',
  'sizzle',
  'crickets',
  'train',
  'horn',
  'siren',
  'whistle',
  'coin',
  'cash',
  'correct',
  'buzzer',
  'drumroll',
  'rimshot',
  'scratch',
  'trombone',
  'fanfare',
  'applause',
  'paper',
  'stamp',
  'plop',
  'chime',
  'gasp',
  'rewind',
  'fireworks',
  'zip',
  'heartbeat',
  'camera',
  'snore',
  'cough',
  'meow',
  'dog',
  'typewriter',
  'cheer',
] as const
export type StageSoundId = (typeof STAGE_SOUNDS)[number]

/** Where somebody stands. The back row is smaller and darker, `near` fills the screen, `away` is off stage. */
export const STAGE_SPOTS = [
  'far-left',
  'left',
  'centre',
  'right',
  'far-right',
  'back-left',
  'back',
  'back-right',
  'near',
  'away',
] as const
export type StageSpot = (typeof STAGE_SPOTS)[number]

/** What kind of answer it is, shown on it before the player picks. */
export const ANSWER_TONES = [
  'sweet',
  'playful',
  'risky',
  'bold',
  'honest',
  'kind',
  'dodge',
  'blame',
  'bluff',
  'sneaky',
  'silent',
] as const
export const AnswerTone = z.enum(ANSWER_TONES)
export type AnswerTone = z.infer<typeof AnswerTone>

/** How a line is said. */
export const VOICE_TONES = [
  'calm',
  'warm',
  'happy',
  'excited',
  'playful',
  'sarcastic',
  'deadpan',
  'stern',
  'serious',
  'dramatic',
  'flirty',
  'angry',
  'annoyed',
  'sad',
  'nervous',
  'scared',
  'surprised',
  'curious',
  'relieved',
  'whisper',
  'soft',
  'loud',
  'shout',
  'mutter',
  'low',
  'shaky',
  'slow',
  'fast',
  'hesitant',
] as const
export const VoiceTone = z.enum(VOICE_TONES)
export type VoiceTone = z.infer<typeof VoiceTone>

/** A sound the voice makes before the first word. */
export const VOICE_SOUNDS = [
  'laugh',
  'chuckle',
  'giggle',
  'sigh',
  'gasp',
  'sob',
  'sniffle',
  'groan',
  'throat',
  'cough',
  'yawn',
] as const
export type VoiceSound = (typeof VOICE_SOUNDS)[number]

/** How soon the next line follows when the story plays by itself. */
export const VOICE_GAPS = ['none', 'quick', 'long'] as const
export type VoiceGap = (typeof VOICE_GAPS)[number]

/** Where the voice comes from, when it is not the place itself. */
export const VOICE_THROUGH = ['radio', 'phone', 'hall', 'thought'] as const
export type VoiceThrough = (typeof VOICE_THROUGH)[number]

export const VoiceStaging = z
  .object({
    tone: VoiceTone.optional(),
    sound: z.enum(VOICE_SOUNDS).optional(),
    gap: z.enum(VOICE_GAPS).optional(),
    through: z.enum(VOICE_THROUGH).optional(),
  })
  .strict()
export type VoiceStaging = z.infer<typeof VoiceStaging>

export const STAGING_LIMITS = {
  effects: 6,
  shots: 3,
  card: 80,
  minMs: 500,
  maxMs: 15_000,
  moves: 6,
  keys: 24,
  own: 2,
  sounds: 4,
  stand: 6,
} as const

const StagedEffect = z
  .object({
    id: z.enum(STAGE_EFFECTS),
    /** When it starts, as a part of the line: 0 is the first letter, 1 the last. */
    at: z.number().min(0).max(1).optional(),
    power: z.enum(['soft', 'strong']).optional(),
  })
  .strict()
export type StagedEffect = z.infer<typeof StagedEffect>

const StagedSound = z
  .object({
    id: z.enum(STAGE_SOUNDS),
    /** When it starts, as a part of the line. */
    at: z.number().min(0).max(1).optional(),
    power: z.enum(['soft', 'strong']).optional(),
  })
  .strict()
export type StagedSound = z.infer<typeof StagedSound>

const StagedSpot = z.object({ who: Slug.max(40), spot: z.enum(STAGE_SPOTS) }).strict()
export type StagedSpot = z.infer<typeof StagedSpot>

/** Where somebody is at one moment. In the middle of the floor, x and y are 0. */
const MoveKey = z
  .object({
    /** A part of the line, from 0 to 1. */
    at: z.number().min(0).max(1),
    /** Percent of the stage: right is more. */
    x: z.number().min(-150).max(150),
    /** Percent of the stage: down is more. */
    y: z.number().min(-150).max(150),
    /** Percent of their usual size. */
    size: z.number().min(20).max(300).default(100),
    /** Degrees, clockwise. */
    tilt: z.number().min(-360).max(360).default(0),
    /** From here on; without it, the face the line gives them. */
    pose: CastPose.optional(),
  })
  .strict()
export type MoveKey = z.infer<typeof MoveKey>

const StagedMove = z
  .object({
    who: Slug.max(40),
    keys: z.array(MoveKey).min(1).max(STAGING_LIMITS.keys),
    /** Jumps from key to key, the way cheap animation does, instead of gliding. */
    jerky: z.boolean().optional(),
  })
  .strict()
export type StagedMove = z.infer<typeof StagedMove>

/** The name a story uses for one of its creator's clips. */
export const ClipName = z.string().regex(/^clip\.[0-9a-f]{32}$/)

/** What the stage does while one line is said. Whatever is left out, the stage chooses from the words. */
export const Staging = z
  .object({
    /** An empty list keeps the stage still on purpose. */
    effects: z.array(StagedEffect).max(STAGING_LIMITS.effects).optional(),
    shots: z.array(z.enum(STAGE_SHOTS)).min(1).max(STAGING_LIMITS.shots).optional(),
    cut: z.enum(STAGE_CUTS).optional(),
    /** Plays over the whole screen before the line, and before its card. */
    clip: ClipName.optional(),
    /** Held up for everybody to see while the line is said. */
    show: AssetId.optional(),
    /** Fills the screen before the line, such as "three hours later". */
    card: cleanSingleLineText(1, STAGING_LIMITS.card).optional(),
    /** Whoever is named here goes where the keys say; everybody else stands where the stage puts them. */
    moves: z.array(StagedMove).max(STAGING_LIMITS.moves).optional(),
    /** Effects of the story's own; `at` is when one starts, as a part of the line. */
    own: z
      .array(z.object({ id: Slug.max(40), at: z.number().min(0).max(1).optional() }).strict())
      .max(STAGING_LIMITS.own)
      .optional(),
    sounds: z.array(StagedSound).max(STAGING_LIMITS.sounds).optional(),
    /** From this line on, until the place changes. Whoever is not named stays where they are. */
    stand: z.array(StagedSpot).max(STAGING_LIMITS.stand).optional(),
    voice: VoiceStaging.optional(),
    /** Stays until the place changes or a later line says otherwise. */
    music: z.enum(STAGE_MUSIC).optional(),
    /** Stays like the music does. */
    mood: z.enum(STAGE_MOODS).optional(),
    /** The line stays at least this long. */
    ms: z.number().int().min(STAGING_LIMITS.minMs).max(STAGING_LIMITS.maxMs).optional(),
  })
  .strict()
export type Staging = z.infer<typeof Staging>
