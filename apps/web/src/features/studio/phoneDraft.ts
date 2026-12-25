import { PHONE_LIMITS, StoryPhone } from '@ep/contracts'

/** A phone while it is being filled in: rows may still be empty, and a chat is one text. */
export interface PhoneDraft {
  owner: string
  code: string
  hint: string
  chats: { with: string; portrait?: string | undefined; talk: string }[]
  photos: { picture: string; text: string; at: string }[]
  calls: { with: string; at: string; kind: 'in' | 'out' | 'missed' }[]
  notes: { title: string; text: string }[]
}

type Message = StoryPhone['chats'][number]['messages'][number]

/** One message a line: `>` in front when the owner wrote it, and the time at the end. */
const LINE = /^(>)?\s*(.*?)(?:\s*\[([^\]]*)\])?$/u
const plain = (text: string) => text.replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim()
const cut = (text: string, max: number) => [...plain(text)].slice(0, max).join('').trim()

export const talkOf = (messages: readonly Message[]) =>
  messages
    .map(({ mine, text, at }) => `${mine ? '> ' : ''}${text}${at ? ` [${at}]` : ''}`)
    .join('\n')

export function messagesFrom(talk: string): Message[] {
  return talk
    .split('\n')
    .flatMap((line) => {
      const [, mine, text = '', at = ''] = plain(line).match(LINE) ?? []
      const said = cut(text, PHONE_LIMITS.text)
      const when = cut(at, PHONE_LIMITS.when)
      return said
        ? [{ ...(mine && { mine: true as const }), text: said, ...(when && { at: when }) }]
        : []
    })
    .slice(0, PHONE_LIMITS.messages)
}

export const draftOf = (phone: StoryPhone | undefined): PhoneDraft => ({
  owner: phone?.owner ?? '',
  code: phone?.lock?.code ?? '',
  hint: phone?.lock?.hint ?? '',
  chats: phone?.chats.map(({ messages, ...chat }) => ({ ...chat, talk: talkOf(messages) })) ?? [],
  photos: phone?.photos.map(({ at = '', ...photo }) => ({ ...photo, at })) ?? [],
  calls: phone?.calls.map(({ at = '', ...call }) => ({ ...call, at })) ?? [],
  notes: phone?.notes.map((note) => ({ ...note })) ?? [],
})

const when = (at: string) => {
  const short = cut(at, PHONE_LIMITS.when)
  return short ? { at: short } : {}
}

/** The phone as players would find it now. Whatever is not filled in yet is left out. */
export function phoneFrom(draft: PhoneDraft, somebody: string): StoryPhone {
  const { name, note, text } = PHONE_LIMITS
  const called = (who: string) => cut(who, name) || somebody
  return StoryPhone.parse({
    owner: called(draft.owner),
    ...(/^\d{4}$/.test(draft.code) && {
      lock: { code: draft.code, ...(plain(draft.hint) && { hint: cut(draft.hint, 120) }) },
    }),
    chats: draft.chats.flatMap(({ talk, portrait, ...chat }) => {
      const messages = messagesFrom(talk)
      return messages.length > 0
        ? [{ with: called(chat.with), ...(portrait && { portrait }), messages }]
        : []
    }),
    photos: draft.photos.map((photo) => ({
      picture: photo.picture,
      text: cut(photo.text, text),
      ...when(photo.at),
    })),
    calls: draft.calls.flatMap(({ with: who, at, kind }) =>
      plain(who) ? [{ with: called(who), kind, ...when(at) }] : [],
    ),
    notes: draft.notes.flatMap((one) =>
      plain(one.text) ? [{ title: called(one.title), text: cut(one.text, note) }] : [],
    ),
  })
}
