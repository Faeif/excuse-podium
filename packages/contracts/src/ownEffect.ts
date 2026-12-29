import { z } from 'zod'
import { cleanSingleLineText } from './player.ts'
import { Slug } from './scenario.ts'

export const OWN_EFFECT_LIMITS = { effects: 6, knobs: 4, code: 8000 } as const

/** Something its creator can turn without touching the code. */
const Knob = z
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
export type EffectKnob = z.infer<typeof Knob>

/**
 * An effect somebody wrote, or had the AI write. The code is not trusted: it only ever runs in the
 * closed box of `apps/web/public/effect-box.html`, never on the page or the server.
 */
export const OwnEffect = z
  .object({
    id: Slug.max(40),
    name: cleanSingleLineText(1, 40),
    code: z.string().min(1).max(OWN_EFFECT_LIMITS.code),
    knobs: z.array(Knob).max(OWN_EFFECT_LIMITS.knobs).default([]),
    /** `line` ends with the current spoken line (default); `scene` persists across the whole scene. */
    scope: z.enum(['line', 'scene']).optional(),
    /** `back` paints behind cast (default); `front` paints an overlay in front of cast. */
    layer: z.enum(['back', 'front']).optional(),
  })
  .strict()
export type OwnEffect = z.infer<typeof OwnEffect>

/** Kept in somebody's library; a story that uses it gets a copy under an id of its own. */
export const NewEffect = OwnEffect.omit({ id: true })
export type NewEffect = z.infer<typeof NewEffect>
export const KeptEffect = NewEffect.extend({ id: z.uuid() })
export type KeptEffect = z.infer<typeof KeptEffect>
