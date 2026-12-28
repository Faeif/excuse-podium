import { GameRules, type RoundFlow } from '@ep/contracts'
import rulesJson from '../../../../../packages/scenarios/rules.json' with { type: 'json' }

type Step = RoundFlow[number]

export const { flow: defaultFlow, turnOrder: defaultTurnOrder } = GameRules.parse(rulesJson)

export function moveStep(flow: RoundFlow, step: Step, by: -1 | 1): RoundFlow {
  const from = flow.indexOf(step)
  const to = from + by
  if (from < 0 || to < 0 || to >= flow.length) return flow
  const rest = flow.filter((item) => item !== step)
  return [...rest.slice(0, to), step, ...rest.slice(to)]
}

export function toggleStep(flow: RoundFlow, step: Step): RoundFlow {
  if (!flow.includes(step)) return [...flow, step]
  return flow.length === 1 ? flow : flow.filter((item) => item !== step)
}
