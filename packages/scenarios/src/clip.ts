import { readFileSync } from 'node:fs'
import { z } from 'zod'

const Text = z.string().min(1)
const Count = z.number().int().positive()

export const ClipRules = z.strictObject({
  timeoutMs: Count,
  /** How long to wait before asking again whether a clip is done. */
  pollMs: Count,
  perHour: Count,
  maxBytes: Count,
  models: z
    .array(
      z.strictObject({
        id: Text,
        name: Text,
        /** What a clip costs, whatever the model asked for it in the end. */
        coins: Count,
        seconds: Count,
        hasSound: z.boolean(),
        ask: z.record(z.string(), z.unknown()),
      }),
    )
    .min(1),
  prompt: Text,
})
export type ClipRules = z.infer<typeof ClipRules>

export const loadClipRules = (): ClipRules =>
  ClipRules.parse(JSON.parse(readFileSync(new URL('../clip.json', import.meta.url), 'utf8')))
