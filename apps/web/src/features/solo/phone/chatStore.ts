import { Slug, SOLO_CHAT_LIMITS, SoloChatMessage } from '@ep/contracts'
import { z } from 'zod'

const KEPT_BUBBLES = 60
/** Where the whole cast writes. */
export const GROUP = 'the-group'

const Chats = z.object({
  threads: z.record(Slug, z.array(SoloChatMessage)),
  /** Where the story stood when they last wrote, and how often they wrote there. */
  stop: z.string(),
  sent: z.number().int().min(0),
})
export type Chats = z.infer<typeof Chats>

const NONE: Chats = { threads: {}, stop: '', sent: 0 }
const keyFor = (storyId: string) => `ep.solo.chat.v1.${storyId}`

export function readChats(storyId: string): Chats {
  try {
    const kept = Chats.safeParse(JSON.parse(localStorage.getItem(keyFor(storyId)) ?? 'null'))
    return kept.success ? kept.data : NONE
  } catch {
    return NONE
  }
}

function writeChats(storyId: string, chats: Chats): Chats {
  try {
    localStorage.setItem(keyFor(storyId), JSON.stringify(chats))
  } catch {
    // Without storage the thread lasts as long as the phone is out.
  }
  return chats
}

export function forgetChats(storyId: string): void {
  try {
    localStorage.removeItem(keyFor(storyId))
  } catch {
    // Nothing was kept, so there is nothing to forget.
  }
}

/** Every stop of the story has battery for a few messages. */
export const messagesLeft = ({ stop, sent }: Chats, now: string) =>
  stop === now ? Math.max(0, SOLO_CHAT_LIMITS.perStop - sent) : SOLO_CHAT_LIMITS.perStop

export function addMessages(
  storyId: string,
  to: string,
  messages: readonly SoloChatMessage[],
  now: string,
): Chats {
  const chats = readChats(storyId)
  const thread = [...(chats.threads[to] ?? []), ...messages].slice(-KEPT_BUBBLES)
  const isMine = messages.some(({ mine }) => mine)
  const before = chats.stop === now ? chats.sent : 0
  return writeChats(storyId, {
    threads: { ...chats.threads, [to]: thread },
    stop: isMine ? now : chats.stop,
    sent: isMine ? before + 1 : chats.sent,
  })
}
