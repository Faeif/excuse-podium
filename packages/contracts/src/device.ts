import { z } from 'zod'
import { phoneInWords, StoryPhone } from './phone.ts'
import { cleanSingleLineText } from './player.ts'
import { AssetId, Slug } from './scenario.ts'
import { CastPose } from './turn.ts'

export const DEVICE_KINDS = [
  'phone',
  'terminal',
  'dossier',
  'recorder',
  'scanner',
  'custom',
] as const
export type DeviceKind = (typeof DEVICE_KINDS)[number]

export const DEVICE_LIMITS = {
  title: 40,
  code: 32,
  hint: 120,
  files: 8,
  pages: 6,
  clips: 6,
  body: 600,
} as const

const Id = Slug.max(40)
const Title = cleanSingleLineText(1, DEVICE_LIMITS.title)

/** Interactive device carried in bag or placed on stage (beyond just a smartphone). */
export const StoryDevice = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('phone'), data: StoryPhone }).strict(),
  z
    .object({
      kind: z.literal('terminal'),
      title: Title,
      lockCode: cleanSingleLineText(1, DEVICE_LIMITS.code).optional(),
      lockHint: cleanSingleLineText(0, DEVICE_LIMITS.hint).optional(),
      files: z
        .array(
          z
            .object({
              name: Title,
              body: cleanSingleLineText(1, DEVICE_LIMITS.body),
              locked: z.boolean().optional(),
            })
            .strict(),
        )
        .min(1)
        .max(DEVICE_LIMITS.files),
    })
    .strict(),
  z
    .object({
      kind: z.literal('dossier'),
      title: Title,
      pages: z
        .array(
          z
            .object({
              heading: cleanSingleLineText(1, 60),
              body: cleanSingleLineText(1, 500),
              image: AssetId.optional(),
              highlight: cleanSingleLineText(1, 80).optional(),
            })
            .strict(),
        )
        .min(1)
        .max(DEVICE_LIMITS.pages),
    })
    .strict(),
  z
    .object({
      kind: z.literal('recorder'),
      title: Title,
      /** Radio frequency (MHz) to tune to reveal secret clips. */
      targetFreq: z.number().min(80).max(110).optional(),
      clips: z
        .array(
          z
            .object({
              label: Title,
              transcript: cleanSingleLineText(1, 300),
              secret: z.boolean().optional(),
            })
            .strict(),
        )
        .min(1)
        .max(DEVICE_LIMITS.clips),
    })
    .strict(),
  z
    .object({
      kind: z.literal('scanner'),
      title: Title,
      /** Optional meter id whose live 0..100 value drives the scanner needle. */
      meterId: Id.optional(),
      labels: z
        .object({
          low: cleanSingleLineText(1, 32),
          mid: cleanSingleLineText(1, 32),
          high: cleanSingleLineText(1, 32),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('custom'),
      title: Title,
      /** References a custom widget in `story.widgets[]` executed in sandbox-box.html. */
      widgetId: Id,
    })
    .strict(),
])
export type StoryDevice = z.infer<typeof StoryDevice>

/** Active item effect when the player taps "Use" from their bag. */
export const ItemAction = z
  .object({
    label: cleanSingleLineText(1, 32),
    consumable: z.boolean().default(false),
    change: z.record(Id, z.number().int().min(-10).max(10)).optional(),
    gives: Id.optional(),
    reply: z
      .object({
        who: Id.optional(),
        say: cleanSingleLineText(1, 320),
        pose: CastPose.optional(),
      })
      .strict()
      .optional(),
    next: Id.optional(),
  })
  .strict()
export type ItemAction = z.infer<typeof ItemAction>

/** Summarizes any interactive device in plain text when shown to an AI character. */
export function deviceInWords(device: StoryDevice): string {
  switch (device.kind) {
    case 'phone':
      return phoneInWords(device.data)
    case 'terminal':
      return [
        `terminal "${device.title}"`,
        ...device.files.map(({ name, body, locked }) =>
          locked ? `file "${name}" [locked]` : `file "${name}": ${body}`,
        ),
      ].join('\n')
    case 'dossier':
      return [
        `dossier "${device.title}"`,
        ...device.pages.map(
          ({ heading, body, highlight }) =>
            `${heading}: ${body}${highlight ? ` [highlight: ${highlight}]` : ''}`,
        ),
      ].join('\n')
    case 'recorder':
      return [
        `recorder "${device.title}"`,
        ...device.clips.map(({ label, transcript }) => `clip "${label}": ${transcript}`),
      ].join('\n')
    case 'scanner':
      return `scanner "${device.title}" (${device.labels.low} / ${device.labels.mid} / ${device.labels.high})`
    case 'custom':
      return `device "${device.title}"`
  }
}
