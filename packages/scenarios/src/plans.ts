import { readFileSync } from 'node:fs'
import { type PlanId, PlanLimits } from '@ep/contracts'
import { z } from 'zod'

const Plans = z.strictObject({ free: PlanLimits, member: PlanLimits })

export const loadPlans = (): Record<PlanId, PlanLimits> =>
  Plans.parse(JSON.parse(readFileSync(new URL('../plans.json', import.meta.url), 'utf8')))
