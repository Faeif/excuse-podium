import { z } from 'zod'
import { cleanSingleLineText } from './player.ts'
import { Slug } from './scenario.ts'

export const SANDBOX_LIMITS = {
  rigs: 10,
  widgets: 10,
  knobs: 8,
  code: 32_000,
  totalStoryCode: 320_000,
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

/** Starter template for a custom Canvas 2D Actor Rig / Stage-2D module. */
export const STARTER_SANDBOX_RIG_CODE = `function drawActor(ctx, s) {
  const cx = s.width * 0.5, cy = s.height * 0.6;
  const bob = Math.sin(s.ms * 0.006) * (s.speaking ? 7 : 3);
  ctx.strokeStyle = '#111827'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath(); ctx.arc(cx, cy - 85 + bob, 38, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  EP.mouth(ctx, cx, cy - 72 + bob, s.speaking ? 0.5 + 0.4 * Math.sin(s.ms * 0.025) : 0, s.pose);
  EP.limb(ctx, { x: cx, y: cy - 47 + bob }, { x: cx, y: cy + 35 + bob }, 7);
}`

/** Starter template for an interactive 16:9 Canvas 2D Minigame using taps, keys, and live knobs. */
export const STARTER_SANDBOX_WIDGET_CODE = `function drawGame(ctx, s) {
  const speed = s.knobs.speed || 3;
  const x = ((s.ms * 0.12 * speed) % (s.width - 80)) + 40;
  const y = s.height * 0.5;
  ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, s.width, s.height);
  ctx.fillStyle = '#22c55e'; ctx.fillRect(s.width * 0.42, 30, s.width * 0.16, s.height - 60);
  ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 20px sans-serif';
  ctx.fillText('TAP OR PRESS SPACE IN GREEN ZONE', 24, 34);
  const hit = s.taps.length > 0 || s.keys['Space'];
  if (hit) {
    const inside = x >= s.width * 0.42 && x <= s.width * 0.58;
    s.finish(inside ? 'great' : 'lose', inside ? 100 : 0);
  }
}`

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
