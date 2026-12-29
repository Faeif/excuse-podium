import { z } from 'zod'
import { cleanSingleLineText } from './player.ts'
import { Slug } from './scenario.ts'

export const TALK_MODES = [
  'excuse',
  'persuade',
  'interrogate',
  'flirt',
  'negotiate',
  'battle',
  'custom',
] as const
export type TalkMode = (typeof TALK_MODES)[number]

export const INTERACTION_LIMITS = {
  goal: 200,
  rubric: 400,
  outcomeLabel: 60,
  outcomeWhen: 200,
  outcomes: 4,
  evidenceMatches: 6,
  acceptedInputs: 12,
  inputAnswer: 80,
  sliderRanges: 5,
  unit: 16,
} as const

const Id = Slug.max(40)

/** Metadata sent to the client so SoloAnswer renders the right challenge widget. */
export const AnswerChallenge = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('evidence'),
      targetWho: Id.optional(),
      /** Option index to fire when the presented item matches an itemId. */
      matchOptionByItem: z.record(Id, z.number().int().min(0)),
      wrongOption: z.number().int().min(0),
    })
    .strict(),
  z
    .object({
      kind: z.literal('input'),
      placeholder: cleanSingleLineText(0, 60).optional(),
      hint: cleanSingleLineText(0, 120).optional(),
      caseSensitive: z.boolean().default(false),
      accepted: z
        .array(cleanSingleLineText(1, INTERACTION_LIMITS.inputAnswer))
        .min(1)
        .max(INTERACTION_LIMITS.acceptedInputs),
      maxTries: z.number().int().min(1).max(5).default(3),
      correctOption: z.number().int().min(0),
      wrongOption: z.number().int().min(0),
    })
    .strict(),
  z
    .object({
      kind: z.literal('slider'),
      min: z.number().min(-10_000).max(10_000),
      max: z.number().min(-10_000).max(10_000),
      step: z.number().positive().default(1),
      unit: cleanSingleLineText(0, INTERACTION_LIMITS.unit).optional(),
      ranges: z
        .array(
          z
            .object({
              min: z.number(),
              max: z.number(),
              option: z.number().int().min(0),
            })
            .strict(),
        )
        .min(2)
        .max(INTERACTION_LIMITS.sliderRanges),
    })
    .strict(),
  z
    .object({
      kind: z.literal('minigame'),
      widgetId: Id,
      timerSec: z.number().int().min(5).max(60).default(15),
      greatOption: z.number().int().min(0).optional(),
      winOption: z.number().int().min(0),
      loseOption: z.number().int().min(0),
    })
    .strict(),
])
export type AnswerChallenge = z.infer<typeof AnswerChallenge>

/** Deterministic $0 text/passcode matcher for `input` challenges (supports Thai & English). */
export function matchTextInput(
  raw: string,
  accepted: readonly string[],
  caseSensitive = false,
): boolean {
  const norm = (value: string) => {
    const collapsed = value.trim().replace(/\s+/g, ' ')
    return caseSensitive ? collapsed : collapsed.toLowerCase()
  }
  const needle = norm(raw)
  if (!needle) return false
  return accepted.some((candidate) => norm(candidate) === needle)
}

/** Deterministic $0 slider range matcher; falls back to the closest range if value lands in a gap. */
export function matchSliderRange<T extends { min: number; max: number }>(
  value: number,
  ranges: readonly T[],
): T | undefined {
  const exact = ranges.find((range) => value >= range.min && value <= range.max)
  if (exact) return exact
  let closest: T | undefined
  let bestDist = Number.POSITIVE_INFINITY
  for (const range of ranges) {
    const dist = value < range.min ? range.min - value : value - range.max
    if (dist < bestDist) {
      bestDist = dist
      closest = range
    }
  }
  return closest
}
