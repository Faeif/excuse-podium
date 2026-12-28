import { z } from 'zod'
import { cleanSingleLineText } from './player.ts'

export const OLD_LIE_LIMITS = { inStory: 6, ask: 120, said: 60, ideas: 3 } as const

/** Stands in a line of the story for whatever the player answered before it began. */
export const LIE = '{lie}'

const Said = cleanSingleLineText(1, OLD_LIE_LIMITS.said)

/** How the question reaches the player: whatever suits the world of the story. */
export const OLD_LIE_WAYS = ['phone', 'letter'] as const

/** What everything about an old lie needs, whoever wrote it. */
export const OldLieShape = {
  ask: cleanSingleLineText(0, OLD_LIE_LIMITS.ask),
  /** Answers for somebody who cannot think of one. The first also stands in when nobody was asked. */
  ideas: z.array(cleanSingleLineText(0, OLD_LIE_LIMITS.said)).min(1).max(OLD_LIE_LIMITS.ideas),
  by: z.enum(OLD_LIE_WAYS).default('phone'),
}

/** What the player told somebody before the story began, in their own words. */
export const ToldBefore = z
  .object({
    who: z.string().min(1).max(60),
    ask: cleanSingleLineText(1, OLD_LIE_LIMITS.ask),
    said: Said,
  })
  .strict()
export type ToldBefore = z.infer<typeof ToldBefore>

export const quoteLie = (text: string, said: string) => text.replaceAll(LIE, said)
