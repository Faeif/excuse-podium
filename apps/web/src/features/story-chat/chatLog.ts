import type { CreatedStory, StoryChatEvent, StoryChatMessage } from '@ep/contracts'
import { RecipeId, STORY_CHAT_LIMITS } from '@ep/contracts'
import type { StoryChange } from '@ep/contracts/story-tools'
import { z } from 'zod'

export type StopReason =
  Extract<StoryChatEvent, { kind: 'end' }>['why'] | 'stopped' | 'busy' | 'too-often'

export type ChatEntry =
  | { id: string; from: 'creator'; text: string }
  | {
      id: string
      from: 'ai'
      text: string
      changes: readonly StoryChange[]
      /** Missing while it is still working. */
      end?: { why: StopReason; coins: number; model: string }
      /** The story before and after, so this one answer can be taken back. Gone after a reload. */
      before?: CreatedStory
      after?: CreatedStory
    }
export type AiEntry = Extract<ChatEntry, { from: 'ai' }>

const Kept = z.array(
  z.object({
    id: z.string(),
    from: z.enum(['creator', 'ai']),
    text: z.string(),
    coins: z.number().default(0),
    model: z.string().default(''),
  }),
)
const KEPT_ENTRIES = 40
const keyFor = (storyId: string) => `ep.chat.v1:${storyId}`

export function readChat(storyId: string): ChatEntry[] {
  try {
    const kept = Kept.parse(JSON.parse(localStorage.getItem(keyFor(storyId)) ?? '[]'))
    return kept.map(({ id, from, text, coins, model }) =>
      from === 'creator'
        ? { id, from, text }
        : { id, from, text, changes: [], end: { why: 'done', coins, model } },
    )
  } catch {
    return []
  }
}

export function keepChat(storyId: string, log: readonly ChatEntry[]) {
  const kept = log.slice(-KEPT_ENTRIES).map((entry) => ({
    id: entry.id,
    from: entry.from,
    text: entry.text,
    ...(entry.from === 'ai' && { coins: entry.end?.coins, model: entry.end?.model }),
  }))
  try {
    localStorage.setItem(keyFor(storyId), JSON.stringify(kept))
  } catch {
    // A full or blocked storage only costs the chat its memory; the story is saved elsewhere.
  }
}

export const forAi = (log: readonly ChatEntry[]): StoryChatMessage[] =>
  log
    .filter(({ text }) => text.trim())
    .slice(-STORY_CHAT_LIMITS.messages)
    .map(({ from, text }) => ({ from, text: text.slice(0, STORY_CHAT_LIMITS.reply) }))

/** What was typed on the start page, kept while the creator signs in. */
const Idea = z.object({
  text: z.string().min(1).max(STORY_CHAT_LIMITS.text),
  recipe: RecipeId.optional(),
})
export type Idea = z.infer<typeof Idea>
const IDEA_KEY = 'ep.idea.v1'

export const keepIdea = (idea: Idea) => sessionStorage.setItem(IDEA_KEY, JSON.stringify(idea))
export function readIdea(): Idea | null {
  try {
    return Idea.parse(JSON.parse(sessionStorage.getItem(IDEA_KEY) ?? 'null'))
  } catch {
    return null
  }
}
export const forgetIdea = () => sessionStorage.removeItem(IDEA_KEY)
