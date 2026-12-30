import { z } from 'zod'
import { cleanSingleLineText } from './player.ts'
import { Slug } from './scenario.ts'

export const SANDBOX_LIMITS = {
  rigs: 10,
  widgets: 10,
  knobs: 8,
  code: 16_000,
  totalStoryCode: 160_000,
} as const

export const SandboxKnob = z
  .object({
    id: z.string().regex(/^[a-z][a-zA-Z0-9]{0,23}$/),
    label: cleanSingleLineText(1, 32),
    min: z.number().min(-10_000).max(10_000),
    max: z.number().min(-10_000).max(10_000),
    value: z.number(),
  })
  .strict()
  .refine(({ min, max, value }) => min < max && value >= min && value <= max, {
    message: 'value has to be between min and max',
  })
export type SandboxKnob = z.infer<typeof SandboxKnob>

/**
 * Custom Canvas 2D / Math character rig executed exclusively inside the hardened `sandbox-box.html` Worker.
 * Receives the built-in `EP.*` math/IK/spring/limb/mouth helper kit at zero character cost.
 */
export const ActorRig = z
  .object({
    id: Slug.max(40),
    name: cleanSingleLineText(1, 40),
    code: z.string().min(1).max(SANDBOX_LIMITS.code),
    knobs: z.array(SandboxKnob).max(SANDBOX_LIMITS.knobs).default([]),
  })
  .strict()
export type ActorRig = z.infer<typeof ActorRig>

/**
 * Interactive sandboxed Canvas 2D widget powering `after.kind === 'minigame'` and `device.kind === 'custom'`.
 */
export const SandboxWidget = z
  .object({
    id: Slug.max(40),
    name: cleanSingleLineText(1, 40),
    kind: z.enum(['minigame', 'device']),
    code: z.string().min(1).max(SANDBOX_LIMITS.code),
    knobs: z.array(SandboxKnob).max(SANDBOX_LIMITS.knobs).default([]),
  })
  .strict()
export type SandboxWidget = z.infer<typeof SandboxWidget>

/** Total byte length of all custom sandbox code (effects + rigs + widgets) in a story. */
export function totalStoryCodeBytes(story: {
  effects?: readonly { code: string }[] | undefined
  rigs?: readonly { code: string }[] | undefined
  widgets?: readonly { code: string }[] | undefined
}): number {
  const all = [...(story.effects ?? []), ...(story.rigs ?? []), ...(story.widgets ?? [])]
  let total = 0
  for (const item of all) total += item.code.length
  return total
}
