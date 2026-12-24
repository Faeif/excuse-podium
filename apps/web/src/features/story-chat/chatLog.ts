import type {
  CreatedStory,
  StoryChatEvent,
  StoryChatMessage,
  StoryChatRequest,
} from '@ep/contracts'
import { RecipeId, STORY_CHAT_LIMITS } from '@ep/contracts'
import type { StoryChange } from '@ep/contracts/story-tools'
import { z } from 'zod'

export interface Order {
  text: string
  recipe?: RecipeId | undefined
  only?: StoryChatRequest['only']
}

export type StopReason =
  Extract<StoryChatEvent, { kind: 'end' }>['why'] | 'stopped' | 'busy' | 'too-often'

/** What the AI did, in the order it did it. */
export type Step =
  | { kind: 'thought'; text: string; since: number; ms?: number }
  | { kind: 'text'; text: string }
  | { kind: 'change'; change: StoryChange }

export type ChatEntry =
  | { id: string; from: 'creator'; text: string }
  | {
      id: string
      from: 'ai'
      since: number
      steps: readonly Step[]
      /** The tool it is writing out right now. */
      doing?: string | undefined
      /** Missing while it is still working. */
      end?: { why: StopReason; coins: number; model: string; ms: number }
      /** What was asked and the story before and after, so this answer can be taken back or
       * tried again. Gone after a reload. */
      order?: Order
      before?: CreatedStory
      after?: CreatedStory
    }
export type AiEntry = Extract<ChatEntry, { from: 'ai' }>

export const textOf = ({ steps }: AiEntry) =>
  steps
    .flatMap((step) => (step.kind === 'text' ? [step.text.trim()] : []))
    .join('\n\n')
    .trim()

type Arrival =
  | { kind: 'thought'; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'change'; change: StoryChange }

/** Adds what just arrived. Pieces of one text or thought join, and a new step ends the thought. */
export function addStep(entry: AiEntry, added: Arrival, now: number): AiEntry {
  const last = entry.steps.at(-1)
  if (added.kind !== 'change' && last?.kind === added.kind) {
    const joined = { ...last, text: last.text + added.text }
    return { ...entry, doing: undefined, steps: [...entry.steps.slice(0, -1), joined] }
  }
  const step = added.kind === 'thought' ? { ...added, since: now } : added
  return { ...entry, doing: undefined, steps: [...endThought(entry.steps, now), step] }
}

export function endThought(steps: readonly Step[], now: number): readonly Step[] {
  const last = steps.at(-1)
  if (last?.kind !== 'thought' || last.ms !== undefined) return steps
  return [...steps.slice(0, -1), { ...last, ms: now - last.since }]
}

const Change = z.object({
  part: z.enum(['story', 'cast', 'meter', 'scene', 'ending']),
  id: z.string(),
  did: z.enum(['added', 'changed', 'removed']),
  name: z.string(),
})
const Kept = z.array(
  z.object({
    id: z.string(),
    from: z.enum(['creator', 'ai']),
    text: z.string().default(''),
    steps: z
      .array(
        z.discriminatedUnion('kind', [
          z.object({ kind: z.literal('text'), text: z.string() }),
          z.object({ kind: z.literal('change'), change: Change }),
        ]),
      )
      .optional(),
    coins: z.number().default(0),
    model: z.string().default(''),
    ms: z.number().default(0),
  }),
)
const KEPT_ENTRIES = 40
const keyFor = (storyId: string) => `ep.chat.v1:${storyId}`

export function readChat(storyId: string): ChatEntry[] {
  try {
    const kept = Kept.parse(JSON.parse(localStorage.getItem(keyFor(storyId)) ?? '[]'))
    return kept.map(({ id, from, text, steps, coins, model, ms }) =>
      from === 'creator'
        ? { id, from, text }
        : {
            id,
            from,
            since: 0,
            steps: steps ?? [{ kind: 'text', text }],
            end: { why: 'done', coins, model, ms },
          },
    )
  } catch {
    return []
  }
}

export function keepChat(storyId: string, log: readonly ChatEntry[]) {
  const kept = log.slice(-KEPT_ENTRIES).map((entry) => {
    if (entry.from === 'creator') return entry
    const { id, from, steps, end } = entry
    return { id, from, steps: steps.filter(({ kind }) => kind !== 'thought'), ...end }
  })
  try {
    localStorage.setItem(keyFor(storyId), JSON.stringify(kept))
  } catch {
    // A full or blocked storage only costs the chat its memory; the story is saved elsewhere.
  }
}

export const forAi = (log: readonly ChatEntry[]): StoryChatMessage[] =>
  log
    .map((entry) => ({
      from: entry.from,
      text: (entry.from === 'ai' ? textOf(entry) : entry.text).slice(0, STORY_CHAT_LIMITS.reply),
    }))
    .filter(({ text }) => text.trim())
    .slice(-STORY_CHAT_LIMITS.messages)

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
