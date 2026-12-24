import { readFileSync } from 'node:fs'
import { z } from 'zod'

const Plan = z.strictObject({
  /** How many changes a month somebody's own AI app may make. */
  connectorEdits: z.number().int().positive(),
})
export const Plans = z.strictObject({ free: Plan, member: Plan })
export type Plans = z.infer<typeof Plans>

export const loadPlans = (): Plans =>
  Plans.parse(JSON.parse(readFileSync(new URL('../plans.json', import.meta.url), 'utf8')))
