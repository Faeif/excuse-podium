import { z } from 'zod'
import { CreatedStory } from './createdStory.ts'
import { Slug } from './scenario.ts'
import { CastPose } from './turn.ts'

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

/**
 * `plan` lays out what it would do, `think` asks and pushes back until the idea is good.
 * Neither has anything to change the story with.
 */
export const CHAT_MODES = ['auto', 'plan', 'think'] as const
export const ChatMode = z.enum(CHAT_MODES)
export type ChatMode = z.infer<typeof ChatMode>

/** What experienced writers know about one craft. The AI reads one when it needs it. */
export const SKILL_IDS = [
  'first-story',
  'comebacks',
  'parts',
  'comedy',
  'thai-talk',
  'human-dialogue',
  'branches',
  'game-mechanics',
  'game-feel',
  'viral-hooks',
  'visual-styles',
  'anime-and-trope-craft',
  'party-chaos',
  'directing',
  'own-effects',
  'actor-rigs',
  'minigames-and-devices',
  'mystery',
  'items',
  'spooky',
  'romance',
  'critique',
  'light-novel-director',
  'saga-world-architect',
  'visual-consistency-pipeline',
] as const
export const SkillId = z.enum(SKILL_IDS)
export type SkillId = z.infer<typeof SkillId>

export const ChatPlan = z
  .object({
    summary: z.string().trim().min(1).max(600),
    steps: z
      .array(
        z
          .object({
            title: z.string().trim().min(1).max(160),
            detail: z.string().trim().max(600).optional(),
            state: z.enum(['todo', 'doing', 'done']).default('todo'),
          })
          .strict(),
      )
      .min(1)
      .max(12),
  })
  .strict()
export type ChatPlan = z.infer<typeof ChatPlan>

export const ChatQuestion = z
  .object({
    question: z.string().trim().min(1).max(300),
    options: z
      .array(
        z
          .object({
            label: z.string().trim().min(1).max(100),
            detail: z.string().trim().max(200).optional(),
            /** A character or a place from the library. */
            picture: z.string().max(100).optional(),
          })
          .strict(),
      )
      .min(2)
      .max(6),
    several: z.boolean().default(false),
  })
  .strict()
export type ChatQuestion = z.infer<typeof ChatQuestion>
export const ChatQuestions = z.array(ChatQuestion).min(1).max(3)

export const Played = z
  .object({
    runs: z.number().int(),
    endings: z.array(z.object({ id: z.string(), title: z.string(), share: z.number() })),
    lines: z.number(),
    choices: z.number(),
  })
  .strict()

export type Played = z.infer<typeof Played>

/** A picture drawn while they talked, by the name a story uses for it. */
export const DrawnPicture = z
  .object({ asset: z.string().max(100), name: z.string(), pose: CastPose })
  .strict()
export type DrawnPicture = z.infer<typeof DrawnPicture>

/** What the creator could ask for next, in their own words. */
export const NextIdeas = z.array(z.string().trim().min(1).max(100)).min(1).max(3)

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
    mode: ChatMode.default('auto'),
    /** Picked by the creator, on top of what the AI reads by itself. */
    skills: z.array(SkillId).max(3).default([]),
    budget: z.number().int().positive().optional(),
  })
  .strict()
export type StoryChatRequest = z.infer<typeof StoryChatRequest>

export const CHAT_STOPS = ['done', 'budget', 'too-long', 'failed', 'no-coins', 'day-full'] as const

/** One line of the answer, which arrives while the AI is still working. */
export const StoryChatEvent = z.discriminatedUnion('kind', [
  /** Run by the receiver on its own copy, with the same tools as the server. */
  z.object({ kind: z.literal('tool'), name: z.string(), input: z.unknown() }).strict(),
  /** The next piece of what it says, and of what it thinks before that. */
  z.object({ kind: z.literal('text'), text: z.string() }).strict(),
  z.object({ kind: z.literal('thought'), text: z.string() }).strict(),
  /** It has started to write out this tool, which can take a while. */
  z.object({ kind: z.literal('doing'), tool: z.string() }).strict(),
  /** What it is going to do, and later how far it got. A newer plan takes the older one's place. */
  z.object({ kind: z.literal('plan'), plan: ChatPlan }).strict(),
  /** It waits for the creator to answer. */
  z.object({ kind: z.literal('ask'), questions: ChatQuestions }).strict(),
  z.object({ kind: z.literal('skill'), skill: SkillId }).strict(),
  z.object({ kind: z.literal('played'), played: Played }).strict(),
  z.object({ kind: z.literal('next'), ideas: NextIdeas }).strict(),
  /** It had this drawn, and it is in the creator's library now. */
  z.object({ kind: z.literal('picture'), picture: DrawnPicture }).strict(),
  /** AI audited the story and is presenting a 1-click Publish Confirmation Card (never auto-publishes without user click). */
  z
    .object({
      kind: z.literal('publish_card'),
      score: z.number().int().min(0).max(100),
      tier: z.enum(['unlisted', 'explore', 'featured']),
      aiAuditPassed: z.boolean(),
      missingPolish: z.array(z.string()),
    })
    .strict(),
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
