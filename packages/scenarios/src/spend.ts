import { readFileSync } from 'node:fs'
import { z } from 'zod'

/** Prices are rounded up from what a typical call costs, so the real bill stays under the limit. */
export const SpendLimits = z.strictObject({
  dailyUsd: z.number().positive(),
  usdPerCall: z.record(z.string(), z.number().positive()),
})
export type SpendLimits = z.infer<typeof SpendLimits>

export function loadSpendLimits(): SpendLimits {
  const path = new URL('../spend.json', import.meta.url)
  return SpendLimits.parse(JSON.parse(readFileSync(path, 'utf8')))
}
