import { z } from 'zod'
import { cleanSingleLineText } from './player.ts'
import { AssetId } from './scenario.ts'

export const PHONE_LIMITS = {
  chats: 5,
  messages: 20,
  photos: 8,
  calls: 10,
  notes: 5,
  name: 40,
  text: 200,
  note: 400,
  when: 16,
} as const
const LIMITS = PHONE_LIMITS

const Name = cleanSingleLineText(1, LIMITS.name)
const When = cleanSingleLineText(0, LIMITS.when).optional()

/** Somebody's phone, lying around in a story: whatever is on it can be read like on a real one. */
export const StoryPhone = z
  .object({
    owner: Name,
    /** Four digits that the player has to find out somewhere else. */
    lock: z
      .object({
        code: z.string().regex(/^\d{4}$/),
        hint: cleanSingleLineText(0, 120).optional(),
      })
      .strict()
      .optional(),
    chats: z
      .array(
        z
          .object({
            with: Name,
            portrait: AssetId.optional(),
            messages: z
              .array(
                z
                  .object({
                    /** Written by the owner of the phone. */
                    mine: z.literal(true).optional(),
                    text: cleanSingleLineText(1, LIMITS.text),
                    at: When,
                  })
                  .strict(),
              )
              .min(1)
              .max(LIMITS.messages),
          })
          .strict(),
      )
      .max(LIMITS.chats)
      .default([]),
    photos: z
      .array(
        z
          .object({ picture: AssetId, text: cleanSingleLineText(0, LIMITS.text), at: When })
          .strict(),
      )
      .max(LIMITS.photos)
      .default([]),
    calls: z
      .array(z.object({ with: Name, at: When, kind: z.enum(['in', 'out', 'missed']) }).strict())
      .max(LIMITS.calls)
      .default([]),
    notes: z
      .array(z.object({ title: Name, text: cleanSingleLineText(1, LIMITS.note) }).strict())
      .max(LIMITS.notes)
      .default([]),
  })
  .strict()
export type StoryPhone = z.infer<typeof StoryPhone>

export const PHONE_APPS = ['chats', 'photos', 'calls', 'notes'] as const
export type PhoneApp = (typeof PHONE_APPS)[number]
export const appsOn = (phone: StoryPhone): PhoneApp[] =>
  PHONE_APPS.filter((app) => phone[app].length > 0)

export const picturesOnPhone = ({ chats, photos }: StoryPhone): string[] => [
  ...chats.flatMap(({ portrait }) => portrait ?? []),
  ...photos.map(({ picture }) => picture),
]

/** Everything on it in words, for a character it is held up to. */
export function phoneInWords({ owner, chats, photos, calls, notes }: StoryPhone): string {
  const at = (when: string | undefined) => (when ? ` [${when}]` : '')
  return [
    ...chats.flatMap(({ with: other, messages }) =>
      messages.map(({ mine, text, at: when }) =>
        mine
          ? `${owner} > ${other}${at(when)}: ${text}`
          : `${other} > ${owner}${at(when)}: ${text}`,
      ),
    ),
    ...photos.map(({ text, at: when }) => `photo${at(when)}: ${text}`),
    ...calls.map(({ with: other, at: when, kind }) => `call ${kind} ${other}${at(when)}`),
    ...notes.map(({ title, text }) => `note "${title}": ${text}`),
  ].join('\n')
}
