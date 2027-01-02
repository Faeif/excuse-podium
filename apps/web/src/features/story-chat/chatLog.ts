import type {
  ChatMode,
  CreatedStory,
  SkillId as Skill,
  StoryChatEvent,
  StoryChatMessage,
  StoryChatRequest,
} from '@ep/contracts'
import {
  ChatPlan,
  ChatQuestions,
  DrawnPicture,
  NextIdeas,
  Played,
  RecipeId,
  SkillId,
  STORY_CHAT_LIMITS,
} from '@ep/contracts'
import { STORY_PARTS, type StoryChange } from '@ep/contracts/story-tools'
import { z } from 'zod'

export interface Order {
  text: string
  recipe?: RecipeId | undefined
  only?: StoryChatRequest['only']
  skills?: Skill[]
  /** The one that is switched on, unless this order needs another. */
  mode?: ChatMode
}

export type StopReason =
  Extract<StoryChatEvent, { kind: 'end' }>['why'] | 'stopped' | 'busy' | 'too-often'

/** Something the AI shows or asks, besides words and changes. */
export type Card = Extract<
  StoryChatEvent,
  { kind: 'plan' | 'ask' | 'skill' | 'played' | 'next' | 'picture' | 'publish_card' }
>

/** What the AI did, in the order it did it. */
export type Step =
  | Card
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

function wordsOf(step: Step): string {
  if (step.kind === 'text') return step.text.trim()
  if (step.kind === 'plan') {
    const steps = step.plan.steps.map(({ title, detail = '', state }, i) =>
      `${i + 1}. [${state}] ${title}. ${detail}`.trim(),
    )
    return `Plan: ${step.plan.summary}\n${steps.join('\n')}`
  }
  if (step.kind === 'picture') return `Drew "${step.picture.name}": ${step.picture.asset}`
  if (step.kind === 'ask')
    return step.questions
      .map(({ question, options }) => `${question} (${options.map((o) => o.label).join(' / ')})`)
      .join('\n')
  return ''
}

/** What the AI should remember of its own answer. */
export const textOf = ({ steps }: AiEntry) =>
  steps
    .map(wordsOf)
    .filter((words) => words)
    .join('\n\n')

type Arrival =
  | { kind: 'thought'; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'change'; change: StoryChange }
  | Card

/** Adds what just arrived. Pieces of one text or thought join, and a new step ends the thought. */
export function addStep(entry: AiEntry, added: Arrival, now: number): AiEntry {
  const last = entry.steps.at(-1)
  if ((added.kind === 'text' || added.kind === 'thought') && last?.kind === added.kind) {
    const joined = { ...last, text: last.text + added.text }
    return { ...entry, doing: undefined, steps: [...entry.steps.slice(0, -1), joined] }
  }
  // A plan is ticked off where it stands, instead of being shown again and again.
  if (added.kind === 'plan' && entry.steps.some(({ kind }) => kind === 'plan')) {
    const steps = entry.steps.map((step) => (step.kind === 'plan' ? added : step))
    return { ...entry, doing: undefined, steps: endThought(steps, now) }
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
  part: z.enum(STORY_PARTS),
  id: z.string(),
  did: z.enum(['added', 'changed', 'removed']),
  name: z.string(),
  code: z.string().optional(),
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
          z.object({ kind: z.literal('plan'), plan: ChatPlan }),
          z.object({ kind: z.literal('ask'), questions: ChatQuestions }),
          z.object({ kind: z.literal('skill'), skill: SkillId }),
          z.object({ kind: z.literal('played'), played: Played }),
          z.object({ kind: z.literal('next'), ideas: NextIdeas }),
          z.object({ kind: z.literal('picture'), picture: DrawnPicture }),
          z.object({
            kind: z.literal('publish_card'),
            score: z.number().int().min(0).max(100),
            tier: z.enum(['unlisted', 'explore', 'featured']),
            aiAuditPassed: z.boolean(),
            missingPolish: z.array(z.string()),
          }),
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

/** A talk that already changed a story belongs to that one, which has an address by now. */
export const isAboutAnother = (log: readonly ChatEntry[]): boolean =>
  log.some((entry) => entry.from === 'ai' && entry.steps.some(({ kind }) => kind === 'change'))
export const forgetChat = (storyId: string) => localStorage.removeItem(keyFor(storyId))

/** Drops the oldest in groups: a talk that keeps its beginning is cheaper to go on with. */
const newest = <T>(talk: readonly T[], most: number, group = 20) =>
  talk.slice(Math.ceil(Math.max(0, talk.length - most) / group) * group)

export const forAi = (log: readonly ChatEntry[]): StoryChatMessage[] =>
  newest(
    log
      .map((entry) => ({
        from: entry.from,
        text: (entry.from === 'ai' ? textOf(entry) : entry.text).slice(0, STORY_CHAT_LIMITS.reply),
      }))
      .filter(({ text }) => text.trim()),
    STORY_CHAT_LIMITS.messages,
  )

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
