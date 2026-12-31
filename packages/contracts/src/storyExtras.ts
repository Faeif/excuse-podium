import { z } from 'zod'
import { ActorVisual, STAGE_3D_PRESETS } from './actorVisual.ts'
import { CatalogSeasonId } from './catalog.ts'
import { StoryFormat, StoryMood } from './mood.ts'
import { cleanSingleLineText } from './player.ts'
import { AssetId, Locale, Slug } from './scenario.ts'

export const PromptWeek = z.string().regex(/^\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3])$/)
export type PromptWeek = z.infer<typeof PromptWeek>

/** One keepsake collected from an ending on the player's trophy shelf. */
export const EndingKeepsake = z
  .object({
    asset: AssetId,
    name: cleanSingleLineText(1, 60),
  })
  .strict()
export type EndingKeepsake = z.infer<typeof EndingKeepsake>

export const TrophyItem = z
  .object({
    story: Slug,
    storyTitle: z.string(),
    endingId: Slug,
    endingTitle: z.string(),
    tone: z.enum(['good', 'bad', 'funny', 'secret']),
    asset: AssetId,
    name: z.string(),
    unlockedAt: z.string(),
    isCreatorStory: z.boolean().optional(),
  })
  .strict()
export type TrophyItem = z.infer<typeof TrophyItem>

export const TrophyShelfResponse = z
  .object({
    trophies: z.array(TrophyItem),
    total: z.number().int().min(0),
  })
  .strict()
export type TrophyShelfResponse = z.infer<typeof TrophyShelfResponse>

/** Friend challenge: answer the same prompt and compare reactions side by side. */
export const CreateChallengeRequest = z
  .object({
    storyId: Slug,
    version: z.number().int().positive().optional(),
    locale: Locale,
    nodeId: Slug.optional(),
    storyTitle: cleanSingleLineText(1, 100),
    prompt: cleanSingleLineText(1, 320),
    listenerId: Slug.optional(),
    listenerName: cleanSingleLineText(1, 60),
    listenerPortrait: AssetId,
    backdrop: AssetId,
    challengerName: cleanSingleLineText(1, 24),
    challengerAnswer: cleanSingleLineText(1, 320),
    challengerReply: cleanSingleLineText(1, 320),
    challengerBelieved: z.boolean(),
  })
  .strict()
export type CreateChallengeRequest = z.infer<typeof CreateChallengeRequest>

export const ChallengeReplyRequest = z
  .object({
    responderName: cleanSingleLineText(1, 24),
    answer: cleanSingleLineText(1, 320),
  })
  .strict()
export type ChallengeReplyRequest = z.infer<typeof ChallengeReplyRequest>

export const ChallengeReplyItem = z
  .object({
    id: z.uuid(),
    responderName: z.string(),
    answer: z.string(),
    reply: z.string(),
    believed: z.boolean(),
    createdAt: z.string(),
  })
  .strict()
export type ChallengeReplyItem = z.infer<typeof ChallengeReplyItem>

export const ChallengeView = z
  .object({
    id: z.uuid(),
    storyId: Slug,
    version: z.number().int().positive().nullable(),
    locale: Locale,
    storyTitle: z.string(),
    prompt: z.string(),
    listenerName: z.string(),
    listenerPortrait: AssetId,
    backdrop: AssetId,
    challengerName: z.string(),
    challengerAnswer: z.string(),
    challengerReply: z.string(),
    challengerBelieved: z.boolean(),
    createdAt: z.string(),
    replies: z.array(ChallengeReplyItem),
  })
  .strict()
export type ChallengeView = z.infer<typeof ChallengeView>

/** Character follow-up inbox after finishing a story. */
export const ChatChannel = z.enum(['dm', 'scene'])
export type ChatChannel = z.infer<typeof ChatChannel>

/** Strict separation between clean Frontia-style Episode DMs and Khui-style Soul Roleplay rooms. */
export const ChatThreadKind = z.enum(['episode_dm', 'soul_rp'])
export type ChatThreadKind = z.infer<typeof ChatThreadKind>

/** Player-facing chat AI quality tiers mapped to live OpenRouter models. */
export const ChatModelTier = z.enum(['economy', 'balanced', 'deep', 'master'])
export type ChatModelTier = z.infer<typeof ChatModelTier>

export const CHAT_MODEL_TIERS: Record<
  ChatModelTier,
  { coins: number; primary: string; fallback: string }
> = {
  economy: {
    coins: 2,
    primary: 'deepseek/deepseek-v4.1-flash',
    fallback: 'qwen/qwen3.8-flash',
  },
  balanced: {
    coins: 5,
    primary: 'anthropic/claude-haiku-5.5',
    fallback: 'google/gemini-3.1-flash-lite',
  },
  deep: {
    coins: 10,
    primary: 'google/gemini-3.8-flash',
    fallback: 'openai/gpt-5.6-luna',
  },
  master: {
    coins: 10,
    primary: 'anthropic/claude-sonnet-5.6',
    fallback: 'google/gemini-3.8-flash',
  },
}

export const SpeakerKind = z.enum(['player', 'character', 'director'])
export type SpeakerKind = z.infer<typeof SpeakerKind>

export const ScenePacingAction = z.enum(['normal', 'add_tension', 'next_beat'])
export type ScenePacingAction = z.infer<typeof ScenePacingAction>

export const CharacterMessageItem = z
  .object({
    id: z.string(),
    sender: z.enum(['character', 'player']),
    body: z.string(),
    createdAt: z.string(),
    channel: ChatChannel.optional(),
    speakerId: z.string().optional(),
    speakerName: z.string().optional(),
    speakerKind: SpeakerKind.optional(),
    mood: z.string().optional(),
    heartDelta: z.number().int().optional(),
    trustDelta: z.number().int().optional(),
    starterChoices: z.array(z.string()).max(4).optional(),
  })
  .strict()
export type CharacterMessageItem = z.infer<typeof CharacterMessageItem>

export const ThreadCastMember = z
  .object({
    id: Slug,
    name: z.string(),
    portrait: AssetId,
    visual: ActorVisual.optional(),
    relation: z.string().optional(),
  })
  .strict()
export type ThreadCastMember = z.infer<typeof ThreadCastMember>

export const CharacterThread = z
  .object({
    story: Slug,
    storyTitle: z.string(),
    endingId: Slug,
    endingTitle: z.string(),
    characterId: Slug,
    characterName: z.string(),
    portrait: AssetId,
    visual: ActorVisual.optional(),
    stagePreset: z.enum(STAGE_3D_PRESETS).optional(),
    format: StoryFormat.optional(),
    backdrop: AssetId,
    isDirectChat: z.boolean().optional(),
    threadKind: ChatThreadKind.optional(),
    playerPersona: z.string().nullable().optional(),
    summary: z.string().nullable().optional(),
    cast: z.array(ThreadCastMember).optional(),
    updatedAt: z.string(),
    messages: z.array(CharacterMessageItem),
    sceneMessages: z.array(CharacterMessageItem).optional(),
  })
  .strict()
export type CharacterThread = z.infer<typeof CharacterThread>

export const InboxQuotaStatus = z
  .object({
    freeUsed: z.number().int().min(0),
    freeLimit: z.number().int().min(0),
    costPerTurn: z.number().int().min(0),
    unlimited: z.boolean(),
    balance: z.number().int().min(0),
  })
  .strict()
export type InboxQuotaStatus = z.infer<typeof InboxQuotaStatus>

export const CharacterInboxResponse = z
  .object({
    threads: z.array(CharacterThread),
    quota: InboxQuotaStatus.optional(),
  })
  .strict()
export type CharacterInboxResponse = z.infer<typeof CharacterInboxResponse>

export const CharacterMessagesResponse = z
  .object({
    story: Slug,
    channel: ChatChannel,
    messages: z.array(CharacterMessageItem),
    nextCursor: z.string().nullable(),
  })
  .strict()
export type CharacterMessagesResponse = z.infer<typeof CharacterMessagesResponse>

export const CharacterStartRequest = z
  .object({
    locale: Locale,
    characterId: Slug.optional(),
  })
  .strict()
export type CharacterStartRequest = z.infer<typeof CharacterStartRequest>

export const CharacterPersonaUpdateRequest = z
  .object({
    persona: cleanSingleLineText(0, 240),
  })
  .strict()
export type CharacterPersonaUpdateRequest = z.infer<typeof CharacterPersonaUpdateRequest>

export const CharacterReplyRequest = z
  .object({
    locale: Locale,
    text: cleanSingleLineText(1, 1000),
    playerName: cleanSingleLineText(1, 24).optional(),
    channel: ChatChannel.optional(),
    pacing: ScenePacingAction.optional(),
    targetCharacterId: Slug.optional(),
    threadKind: ChatThreadKind.optional(),
    modelTier: ChatModelTier.optional(),
    action: z.enum(['send', 'continue', 'regenerate']).optional(),
  })
  .strict()
export type CharacterReplyRequest = z.infer<typeof CharacterReplyRequest>

export const CharacterReplyBilling = z
  .object({
    usedFreeSlot: z.boolean(),
    coinsSpent: z.number().int().min(0),
    freeRemaining: z.number().int().min(0),
    balance: z.number().int().min(0),
    unlimited: z.boolean(),
  })
  .strict()
export type CharacterReplyBilling = z.infer<typeof CharacterReplyBilling>

/** Persistent 4-tier character memories & pinned messages inside Character Inbox & Scene. */
export const CharacterMemoryKind = z.enum(['memory', 'pin', 'semantic', 'episodic', 'auto'])
export type CharacterMemoryKind = z.infer<typeof CharacterMemoryKind>

export const CharacterMemoryItem = z
  .object({
    id: z.uuid(),
    kind: CharacterMemoryKind,
    content: z.string(),
    importance: z.number().int().min(1).max(5).optional(),
    visibility: z.enum(['private', 'shared']).optional(),
    accessCount: z.number().int().min(0).optional(),
    createdAt: z.string(),
  })
  .strict()
export type CharacterMemoryItem = z.infer<typeof CharacterMemoryItem>

export const CharacterMemoryCreateRequest = z
  .object({
    kind: CharacterMemoryKind.default('memory'),
    content: cleanSingleLineText(1, 200),
    importance: z.number().int().min(1).max(5).optional(),
    visibility: z.enum(['private', 'shared']).optional(),
  })
  .strict()
export type CharacterMemoryCreateRequest = z.infer<typeof CharacterMemoryCreateRequest>

export const CharacterMemoryListResponse = z
  .object({
    memories: z.array(CharacterMemoryItem),
  })
  .strict()
export type CharacterMemoryListResponse = z.infer<typeof CharacterMemoryListResponse>

/** Weekly writing prompt ranked strictly by real play counts. */
export const WeeklyPromptEntry = z
  .object({
    slug: z.uuid(),
    title: z.string(),
    tagline: z.string(),
    backdrop: AssetId,
    portrait: AssetId,
    creatorName: z.string().nullable(),
    plays: z.number().int().min(0),
    hearts: z.number().int().min(0),
  })
  .strict()
export type WeeklyPromptEntry = z.infer<typeof WeeklyPromptEntry>

export const WeeklyPromptView = z
  .object({
    week: PromptWeek,
    title: z.string(),
    brief: z.string(),
    endsAt: z.string(),
    suggestedGenre: CatalogSeasonId,
    suggestedMood: StoryMood,
    entries: z.array(WeeklyPromptEntry),
  })
  .strict()
export type WeeklyPromptView = z.infer<typeof WeeklyPromptView>

/** Live solo spectating & friend heckles. */
export const HECKLE_STAMPS = ['cap', 'lol', 'sus', 'cheer'] as const
export type HeckleStamp = (typeof HECKLE_STAMPS)[number]

export const WatchCode = z.string().regex(/^[A-Z2-9]{6}$/)
export type WatchCode = z.infer<typeof WatchCode>

export const SoloWatchMeter = z
  .object({
    label: z.string().max(60),
    value: z.number().int().min(0).max(100),
    goal: z.number().int().min(0).max(100),
  })
  .strict()

export const SoloWatchSyncRequest = z
  .object({
    storyId: Slug,
    title: cleanSingleLineText(1, 100),
    playerName: cleanSingleLineText(1, 24).optional(),
    backdrop: AssetId,
    speakerName: cleanSingleLineText(0, 60).optional(),
    speakerPortrait: AssetId.optional(),
    line: cleanSingleLineText(0, 320),
    prompt: cleanSingleLineText(0, 320).optional(),
    meters: z.array(SoloWatchMeter).max(5).default([]),
    endingTitle: cleanSingleLineText(0, 100).optional(),
  })
  .strict()
export type SoloWatchSyncRequest = z.infer<typeof SoloWatchSyncRequest>

export const SoloWatchHeckleRequest = z
  .object({
    name: cleanSingleLineText(1, 20),
    text: cleanSingleLineText(1, 60),
    stamp: z.enum(HECKLE_STAMPS).optional(),
  })
  .strict()
export type SoloWatchHeckleRequest = z.infer<typeof SoloWatchHeckleRequest>

export const SoloWatchHeckle = z
  .object({
    id: z.string(),
    name: z.string(),
    text: z.string(),
    stamp: z.enum(HECKLE_STAMPS).optional(),
    at: z.number().int(),
  })
  .strict()
export type SoloWatchHeckle = z.infer<typeof SoloWatchHeckle>

export const SoloWatchState = SoloWatchSyncRequest.extend({
  code: WatchCode,
  seq: z.number().int().min(0),
  viewers: z.number().int().min(0),
  heckles: z.array(SoloWatchHeckle).max(20),
}).strict()
export type SoloWatchState = z.infer<typeof SoloWatchState>
