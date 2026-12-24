import { z } from 'zod'
import { CreatedStory } from './createdStory.ts'
import { Slug } from './scenario.ts'

export const RECIPE_IDS = [
  'caught',
  'whodunit',
  'love-triangle',
  'ghost',
  'court',
  'survive',
  'leaked-chat',
  'our-gang',
] as const
export const RecipeId = z.enum(RECIPE_IDS)
export type RecipeId = z.infer<typeof RecipeId>

export const STORY_CHAT_LIMITS = { text: 8000, reply: 12_000, messages: 60 } as const

/** How long the AI thinks before it acts. */
export const CHAT_EFFORTS = ['low', 'medium', 'high'] as const
export const ChatEffort = z.enum(CHAT_EFFORTS)
export type ChatEffort = z.infer<typeof ChatEffort>

/** What the creator and the AI said so far. The story itself is always sent as it is now. */
export const StoryChatMessage = z
  .object({
    from: z.enum(['creator', 'ai']),
    text: z.string().trim().min(1).max(STORY_CHAT_LIMITS.reply),
  })
  .strict()
export type StoryChatMessage = z.infer<typeof StoryChatMessage>

export const StoryChatRequest = z
  .object({
    story: CreatedStory,
    text: z.string().trim().min(1).max(STORY_CHAT_LIMITS.text),
    earlier: z.array(StoryChatMessage).max(STORY_CHAT_LIMITS.messages).default([]),
    recipe: RecipeId.optional(),
    /** Nothing but this item may change. */
    only: z
      .object({ part: z.enum(['cast', 'meter', 'scene', 'ending']), id: Slug })
      .strict()
      .optional(),
    model: z.string().max(100).optional(),
    effort: ChatEffort.default('medium'),
    budget: z.number().int().positive().optional(),
  })
  .strict()
export type StoryChatRequest = z.infer<typeof StoryChatRequest>

export const CHAT_STOPS = ['done', 'budget', 'too-long', 'failed', 'day-full'] as const

/** One line of the answer, which arrives while the AI is still working. */
export const StoryChatEvent = z.discriminatedUnion('kind', [
  /** Run by the receiver on its own copy, with the same tools as the server. */
  z.object({ kind: z.literal('tool'), name: z.string(), input: z.unknown() }).strict(),
  /** The next piece of what it says, and of what it thinks before that. */
  z.object({ kind: z.literal('text'), text: z.string() }).strict(),
  z.object({ kind: z.literal('thought'), text: z.string() }).strict(),
  /** It has started to write out this tool, which can take a while. */
  z.object({ kind: z.literal('doing'), tool: z.string() }).strict(),
  z
    .object({
      kind: z.literal('end'),
      why: z.enum(CHAT_STOPS),
      coins: z.number().nonnegative(),
      model: z.string(),
    })
    .strict(),
])
export type StoryChatEvent = z.infer<typeof StoryChatEvent>

export const ChatModel = z
  .object({
    id: z.string(),
    name: z.string(),
    isRecommended: z.boolean(),
    canThink: z.boolean(),
    /** Coins for a typical small change, and for writing a whole story. */
    editCoins: z.number().positive(),
    storyCoins: z.number().positive(),
  })
  .strict()
export type ChatModel = z.infer<typeof ChatModel>

export const ChatModels = z
  .object({
    models: z.array(ChatModel),
    defaultModel: z.string(),
    budget: z.object({ min: z.number(), default: z.number(), max: z.number() }).strict(),
  })
  .strict()
export type ChatModels = z.infer<typeof ChatModels>
