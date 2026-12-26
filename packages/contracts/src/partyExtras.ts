import { z } from 'zod'

export const CapFloodDecision = z
  .object({
    triggered: z.boolean(),
    capCount: z.number().int().nonnegative(),
    threshold: z.number().int().positive(),
    stickerId: z.enum(['sticker.cross', 'sticker.fire']),
    lineIndex: z.number().int().min(0).max(2),
  })
  .strict()
export type CapFloodDecision = z.infer<typeof CapFloodDecision>

export const DEFAULT_CAP_FLOOD_THRESHOLD = 5

/** Deterministic crowd CAP! flood roast trigger (zero LLM cost). */
export function evaluateCapFlood(
  capCount: number,
  threshold: number = DEFAULT_CAP_FLOOD_THRESHOLD,
): CapFloodDecision {
  const safeCount = Math.max(0, Math.floor(capCount))
  const safeThreshold = Math.max(1, Math.floor(threshold))
  const triggered = safeCount >= safeThreshold
  const overflow = Math.max(0, safeCount - safeThreshold)
  return {
    triggered,
    capCount: safeCount,
    threshold: safeThreshold,
    stickerId: overflow >= safeThreshold ? 'sticker.fire' : 'sticker.cross',
    lineIndex: overflow % 3,
  }
}
