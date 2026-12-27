import { z } from 'zod'
import { FLOW_STEPS, FlowStep } from './phase.ts'
import { cleanSingleLineText } from './player.ts'

export const LOCALES = ['th', 'en'] as const
export const Locale = z.enum(LOCALES)
export type Locale = z.infer<typeof Locale>

export const Slug = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
export type Slug = z.infer<typeof Slug>
export const EpochMs = z.number().int().nonnegative()
export const AssetId = z.string().regex(/^[a-z]+(?:\.[a-z0-9-]+)+$/)
export const StorageObjectKey = z
  .string()
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9/_\-.]{0,255}$/)
  .refine((k) => !k.includes('..'), { message: 'storage key must not contain path traversal' })
const Text = z.string().trim().min(1)

export const CastRole = z.enum(['lead', 'bubble'])

export const CastMember = z.object({
  id: Slug,
  role: CastRole,
  asset: AssetId,
})
export type CastMember = z.infer<typeof CastMember>

export const StageSpec = z
  .object({
    id: Slug,
    backdrop: AssetId,
    cast: z.array(CastMember).min(1).max(3),
    situations: z.array(Slug).min(1),
  })
  .refine((s) => s.cast.filter((c) => c.role === 'lead').length === 1, {
    message: 'exactly one lead cast member (the TTS voice)',
    path: ['cast'],
  })
export type StageSpec = z.infer<typeof StageSpec>

const PersonaText = cleanSingleLineText(1, 160)
export const CastPersona = z
  .object({
    want: PersonaText,
    secret: PersonaText,
    softSpot: PersonaText,
    bonds: z.record(Slug, PersonaText),
  })
  .strict()
export type CastPersona = z.infer<typeof CastPersona>

export const TwistPrompt = z.object({ id: Slug, text: cleanSingleLineText(1, 120) }).strict()
export type TwistPrompt = z.infer<typeof TwistPrompt>

export const StageContent = z.object({
  title: Text,
  tagline: Text,
  cast: z.record(Slug, z.object({ name: Text, criterion: Text })),
  situations: z.record(Slug, Text),
  words: z.object({ must: z.array(Text).min(1), banned: z.array(Text).min(1) }),
  /** Stage-specific evidence twists so medieval or dorm scenes never get anachronistic twists. */
  twists: z.array(TwistPrompt).min(1).optional(),
})
export type StageContent = z.infer<typeof StageContent>

export const ChallengeCategory = z.enum(['self-sabotage', 'voice', 'odd-rule', 'constraint'])
export const ChallengePrompt = z
  .object({ id: Slug, category: ChallengeCategory, title: Text, rule: Text })
  .strict()
export type ChallengePrompt = z.infer<typeof ChallengePrompt>

export const DeckContent = z
  .object({
    sabotage: z
      .object({
        must: z.array(cleanSingleLineText(1, 40)).min(1),
        banned: z.array(cleanSingleLineText(1, 40)).min(1),
      })
      .strict(),
    challenges: z.array(ChallengePrompt).min(1),
    twists: z.array(TwistPrompt).min(1),
  })
  .strict()
export type DeckContent = z.infer<typeof DeckContent>

const Seconds = z.number().int().positive()
const Points = z.number().int()

export const RoundFlow = z
  .array(FlowStep)
  .min(1)
  .refine((steps) => new Set(steps).size === steps.length, { message: 'flow repeats a step' })
export type RoundFlow = z.infer<typeof RoundFlow>

/** `oneByOne`: everyone watches one excuse and its verdict before the next player speaks. */
export const TurnOrder = z.enum(['oneByOne', 'together'])
export type TurnOrder = z.infer<typeof TurnOrder>

export const JUDGE_MOODS = ['kind', 'normal', 'harsh'] as const
export const JUDGE_TASTES = ['believable', 'funny', 'creative', 'inCharacter'] as const
export const JUDGE_ARCHETYPES = [
  'classic',
  'narcissist',
  'mishearer',
  'fortuneteller',
  'feuding',
  'impatient',
  'pet',
] as const
export const JudgeArchetype = z.enum(JUDGE_ARCHETYPES)
export type JudgeArchetype = z.infer<typeof JudgeArchetype>

export const ROOM_FORMATS = ['classic', 'alibi-sync', 'courtroom-duel'] as const
export const RoomFormat = z.enum(ROOM_FORMATS)
export type RoomFormat = z.infer<typeof RoomFormat>

const Appetite = z.number().int().min(0).max(100)
/** How much each quality counts. Only the proportions matter. */
export const JudgeTaste = z
  .strictObject({
    believable: Appetite,
    funny: Appetite,
    creative: Appetite,
    inCharacter: Appetite,
  })
  .refine((taste) => JUDGE_TASTES.some((name) => taste[name] > 0), {
    message: 'the judges must look at something',
  })
export type JudgeTaste = z.infer<typeof JudgeTaste>

export const JudgeStyle = z.strictObject({
  mood: z.enum(JUDGE_MOODS),
  taste: JudgeTaste.optional(),
  archetype: JudgeArchetype.optional(),
  customRule: cleanSingleLineText(1, 120).optional(),
})
export type JudgeStyle = z.infer<typeof JudgeStyle>

/** Each quality's part of the judges' score, in whole percent. */
export function tasteShares(taste: JudgeTaste): JudgeTaste {
  const sum = JUDGE_TASTES.reduce((total, name) => total + taste[name], 0)
  const share = (name: keyof JudgeTaste) => Math.round((taste[name] / sum) * 100)
  return {
    believable: share('believable'),
    funny: share('funny'),
    creative: share('creative'),
    inCharacter: share('inCharacter'),
  }
}

export const GameRules = z
  .object({
    defendantsPerRound: z.number().int().min(1),
    flow: RoundFlow.default([...FLOW_STEPS]),
    turnOrder: TurnOrder.default('together'),
    format: RoomFormat.optional(),
    seconds: z
      .object({
        eyecatch: Seconds,
        sabotage: Seconds,
        challengePick: Seconds,
        prep: Seconds,
        record: Seconds,
        recordUpload: Seconds.optional(),
        verdict: Seconds.optional(),
        twist: Seconds,
        reconnect: Seconds,
      })
      .strict(),
    points: z
      .object({
        mustSay: Points,
        banned: Points,
        challenge: Points,
        snipeBonus: Points,
        predictCorrect: Points,
        juryTop: z.array(Points).min(1),
      })
      .strict(),
    limits: z
      .object({
        sabotagePerJuror: z.number().int().positive(),
        sabotagePerDefendant: z.number().int().positive(),
        challengeChoices: z.number().int().positive(),
        heckleMaxChars: z.number().int().positive(),
        heckleCooldownSeconds: Seconds,
        reaction: z
          .strictObject({ batchMs: z.int().positive(), cooldownMs: z.int().positive() })
          .optional(),
        createCardMaxChars: z.number().int().positive(),
        twistsPerRound: z.number().int().nonnegative(),
      })
      .strict(),
    scoring: z
      .object({
        aiWeight: z.number().min(0).max(1),
        crowdWeight: z.number().min(0).max(1),
        /** Imaginary even votes, so one real vote cannot swing the crowd score to 0 or 1000. */
        crowdPriorVotes: z.number().positive(),
        runoffGap: z.number().nonnegative(),
        inputMultipliers: z
          .object({
            voice: z.number().gt(0).max(2),
            text: z.number().gt(0).max(2),
            choice: z.number().gt(0).max(2),
          })
          .strict(),
        /** Left out, the judges give one overall score the way they always did. */
        judges: JudgeStyle.optional(),
      })
      .strict()
      .refine((s) => Math.abs(s.aiWeight + s.crowdWeight - 1) < 1e-9, {
        message: 'aiWeight + crowdWeight must equal 1',
      }),
  })
  .strict()
export type GameRules = z.infer<typeof GameRules>
