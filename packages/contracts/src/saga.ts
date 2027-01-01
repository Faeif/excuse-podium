import { z } from 'zod'
import { cleanSingleLineText } from './player.ts'
import { AssetId, Locale, Slug } from './scenario.ts'

export const SAGA_WRITING_STYLES = [
  'light-novel',
  'manhwa-action',
  'anime-thriller',
  'romcom-drama',
  'dark-fantasy',
  'romance-slowburn',
  'romance-dark',
  'romance-idol',
  'romance-historical',
  'comedy-viral',
  'mystery-noir',
  'horror-thai',
  'scifi-cyber',
  'stem-mission',
] as const
export const SagaWritingStyle = z.enum(SAGA_WRITING_STYLES)
export type SagaWritingStyle = z.infer<typeof SagaWritingStyle>

export const SAGA_ROMANCE_SUBGENRES = [
  'ceo-contract',
  'campus-firstlove',
  'dark-gothic',
  'idol-secret',
  'villainess-isekai',
  'cozy-midnight',
  'cyber-romance',
  'historical-palace',
  'romcom',
] as const
export const SagaRomanceSubGenre = z.enum(SAGA_ROMANCE_SUBGENRES)
export type SagaRomanceSubGenre = z.infer<typeof SagaRomanceSubGenre>

export const SAGA_BGM_MOODS = [
  'academy',
  'midnight',
  'duel',
  'tension',
  'romance',
  'victory',
  'cozy-cafe',
  'gothic-waltz',
  'cyber-synth',
  'palace-flute',
] as const
export const SagaBgmMood = z.enum(SAGA_BGM_MOODS)
export type SagaBgmMood = z.infer<typeof SagaBgmMood>

export interface AffinityTierInfo {
  tier: 1 | 2 | 3 | 4 | 5
  id: 'stranger' | 'curious' | 'flutter' | 'close' | 'devoted'
  labelTh: string
  labelEn: string
  min: number
  max: number
}

export function affinityTierFor(score: number): AffinityTierInfo {
  const s = Math.max(0, Math.min(100, Math.round(score)))
  if (s >= 85) {
    return {
      tier: 5,
      id: 'devoted',
      labelTh: 'ผูกพันแท้',
      labelEn: 'Devoted',
      min: 85,
      max: 100,
    }
  }
  if (s >= 65) {
    return {
      tier: 4,
      id: 'close',
      labelTh: 'ใกล้ชิดพิเศษ',
      labelEn: 'Special Bond',
      min: 65,
      max: 84,
    }
  }
  if (s >= 40) {
    return {
      tier: 3,
      id: 'flutter',
      labelTh: 'หวั่นไหว',
      labelEn: 'Fluttering',
      min: 40,
      max: 64,
    }
  }
  if (s >= 20) {
    return {
      tier: 2,
      id: 'curious',
      labelTh: 'เริ่มสนใจ',
      labelEn: 'Curious',
      min: 20,
      max: 39,
    }
  }
  return {
    tier: 1,
    id: 'stranger',
    labelTh: 'คนแปลกหน้า',
    labelEn: 'Guarded',
    min: 0,
    max: 19,
  }
}

export const SAGA_TIMES_OF_DAY = ['morning', 'noon', 'sunset', 'midnight'] as const
export const SagaTimeOfDay = z.enum(SAGA_TIMES_OF_DAY)
export type SagaTimeOfDay = z.infer<typeof SagaTimeOfDay>

export const SAGA_MODEL_TIERS = ['spark', 'aurora', 'stella'] as const
export const SagaModelTier = z.enum(SAGA_MODEL_TIERS)
export type SagaModelTier = z.infer<typeof SagaModelTier>

export const SAGA_MODEL_COIN_COST: Record<SagaModelTier, number> = {
  spark: 2,
  aurora: 5,
  stella: 10,
}

export const SAGA_TTS_COIN_COST = 2

export const SAGA_MODEL_DISPLAY: Record<
  SagaModelTier,
  { provider: string; name: string; shortName: string; recommended?: boolean }
> = {
  spark: { provider: 'OpenAI', name: 'GPT', shortName: 'GPT' },
  aurora: {
    provider: 'Google',
    name: 'Gemini',
    shortName: 'Gemini',
    recommended: true,
  },
  stella: { provider: 'Anthropic', name: 'Claude', shortName: 'Claude' },
}

export const SAGA_TTS_STYLES = ['natural', 'soft', 'dramatic', 'anime'] as const
export const SagaTtsStyle = z.enum(SAGA_TTS_STYLES)
export type SagaTtsStyle = z.infer<typeof SagaTtsStyle>

export const SagaTtsRequest = z
  .object({
    text: z.string().trim().min(1).max(600),
    speaker: z.string().max(48).optional(),
    expression: z.string().max(40).optional(),
    speed: z.number().min(0.75).max(1.4).optional(),
    style: SagaTtsStyle.optional(),
    locale: Locale.default('th'),
    contentLocale: z.string().min(2).max(16).optional(),
  })
  .strict()
export type SagaTtsRequest = z.infer<typeof SagaTtsRequest>

export const SafeSagaVideoUrl = z
  .string()
  .max(240)
  .regex(/^\/files\/video\/[a-z0-9._-]+\.mp4$|^own\.clip\.[a-z0-9-]+$|^\/api\/clips\/[a-z0-9-]+$/)
export type SafeSagaVideoUrl = z.infer<typeof SafeSagaVideoUrl>

export const SAGA_CAMERA_MOVES = [
  'normal',
  'close_up',
  'pan_left',
  'pan_right',
  'shake',
  'flash',
  'slow_zoom',
  'dutch_left',
  'dutch_right',
  'push_in_dramatic',
  'pull_back_wide',
  'whip_pan',
  'over_shoulder',
] as const
export const SagaCameraMove = z.enum(SAGA_CAMERA_MOVES)
export type SagaCameraMove = z.infer<typeof SagaCameraMove>

export const SAGA_SFX_TAGS = [
  'none',
  'sword_clash',
  'wood_slice',
  'crystal_crack',
  'footsteps',
  'gasp',
  'crowd_murmur',
  'magic_pulse',
  'heartbeat',
  'rain_drop',
  'page_turn',
  'door_slide',
  'chime_love',
  'glass_clink',
  'phone_vibe',
  'thunder_soft',
  'crowd_cheer',
] as const
export const SagaSfxTag = z.enum(SAGA_SFX_TAGS)
export type SagaSfxTag = z.infer<typeof SagaSfxTag>

export const SAGA_COVER_PRESETS = [
  'manhwa-gold',
  'action-crimson',
  'anime-sky',
  'noir-mono',
  'romance-rose',
] as const
export const SagaCoverPreset = z.enum(SAGA_COVER_PRESETS)
export type SagaCoverPreset = z.infer<typeof SagaCoverPreset>

export const SagaCoverTypography = z
  .object({
    preset: SagaCoverPreset.default('manhwa-gold'),
    kicker: cleanSingleLineText(1, 60).optional(),
    subtitle: cleanSingleLineText(1, 100).optional(),
    badge: cleanSingleLineText(1, 36).optional(),
  })
  .strict()
export type SagaCoverTypography = z.infer<typeof SagaCoverTypography>

export const SagaPersona = z
  .object({
    name: cleanSingleLineText(1, 36),
    role: cleanSingleLineText(1, 120).optional(),
    portrait: z.string().max(120).optional(),
  })
  .strict()
export type SagaPersona = z.infer<typeof SagaPersona>

export const SagaChoice = z
  .object({
    id: z.string().min(1).max(48),
    tone: z.enum(['bold', 'tactical', 'cool', 'sweet', 'wild']).default('bold'),
    label: cleanSingleLineText(2, 120),
  })
  .strict()
export type SagaChoice = z.infer<typeof SagaChoice>

export const MicroBeat = z
  .object({
    kind: z.enum(['narration', 'dialogue', 'action_cg', 'thought', 'system']),
    speaker: z.string().max(48).optional(),
    speakerName: z.string().max(64).optional(),
    expression: z.string().max(40).optional(),
    secondary: z.string().max(48).optional(),
    secondaryExpression: z.string().max(40).optional(),
    text: z.string().trim().min(1).max(320),
    cgId: z.string().max(80).optional(),
    backdrop: z.string().max(120).optional(),
    timeOfDay: SagaTimeOfDay.optional(),
    camera: SagaCameraMove.optional(),
    bgmMood: SagaBgmMood.optional(),
    sfx: SagaSfxTag.optional(),
    videoUrl: SafeSagaVideoUrl.optional(),
  })
  .strict()
export type MicroBeat = z.infer<typeof MicroBeat>

export const SagaOpeningRoute = z
  .object({
    id: Slug.max(48),
    title: cleanSingleLineText(2, 72),
    subtitle: cleanSingleLineText(4, 180),
    badge: cleanSingleLineText(1, 32).optional(),
    coverAssetId: z.string().min(2).max(120),
    startNodeId: Slug.max(48),
    scriptedFrames: z.array(MicroBeat).max(80).optional(),
    openingChoices: z.array(SagaChoice).max(4).optional(),
  })
  .strict()
export type SagaOpeningRoute = z.infer<typeof SagaOpeningRoute>

export const SagaSlashCommand = z
  .object({
    command: z
      .string()
      .trim()
      .regex(/^\/[^\s]{1,24}$/),
    label: cleanSingleLineText(1, 48),
    description: cleanSingleLineText(2, 140),
    directive: z.string().trim().min(6).max(600),
    badge: cleanSingleLineText(1, 24).optional(),
  })
  .strict()
export type SagaSlashCommand = z.infer<typeof SagaSlashCommand>

export const SAGA_TEMPLATES = ['cinema-vn', 'chat-drama', 'dossier', 'storybook'] as const
export const SagaTemplate = z.enum(SAGA_TEMPLATES)
export type SagaTemplate = z.infer<typeof SagaTemplate>

export const SAGA_PROGRESSION_MODES = ['none', 'rank', 'countdown', 'meters'] as const
export const SagaProgressionMode = z.enum(SAGA_PROGRESSION_MODES)
export type SagaProgressionMode = z.infer<typeof SagaProgressionMode>

export const SAGA_RELATIONSHIP_MODES = [
  'romance',
  'trust',
  'rivalry',
  'suspicion',
  'custom',
  'none',
] as const
export const SagaRelationshipMode = z.enum(SAGA_RELATIONSHIP_MODES)
export type SagaRelationshipMode = z.infer<typeof SagaRelationshipMode>

export const SagaAccentTone = z.enum(['marquee', 'onair', 'logic', 'drama', 'saved', 'chaos'])
export type SagaAccentTone = z.infer<typeof SagaAccentTone>

export const SagaHudMeter = z
  .object({
    id: Slug.max(32),
    labelTh: cleanSingleLineText(1, 32),
    labelEn: cleanSingleLineText(1, 32),
    value: z.number().int().min(0).max(100),
    max: z.number().int().min(1).max(999).default(100),
    unit: cleanSingleLineText(1, 12).optional(),
    tone: SagaAccentTone.default('marquee'),
  })
  .strict()
export type SagaHudMeter = z.infer<typeof SagaHudMeter>

export const SagaPresentation = z
  .object({
    template: SagaTemplate.default('cinema-vn'),
    progressionMode: SagaProgressionMode.default('none'),
    rankScale: z.array(cleanSingleLineText(1, 8)).min(2).max(10).optional(),
    countdownLabelTh: cleanSingleLineText(1, 24).optional(),
    countdownLabelEn: cleanSingleLineText(1, 24).optional(),
    countdownStart: z.number().int().min(1).max(999).optional(),
    relationshipMode: SagaRelationshipMode.default('romance'),
    showClock: z.boolean().default(true),
    showInputBar: z.boolean().default(true),
    hudMeters: z.array(SagaHudMeter).max(3).default([]),
  })
  .strict()
export type SagaPresentation = z.infer<typeof SagaPresentation>

export const SagaWorldBible = z
  .object({
    premise: z.string().trim().min(20).max(7500),
    rules: z.array(cleanSingleLineText(4, 240)).max(16).default([]),
    toneTags: z.array(cleanSingleLineText(1, 32)).max(10).default([]),
    writingStyle: SagaWritingStyle.default('light-novel'),
    worldClock: z
      .object({
        startTime: z
          .string()
          .regex(/^\d{2}:\d{2}$/)
          .default('16:14'),
        startDayLabel: cleanSingleLineText(1, 48).default('Day 1'),
      })
      .strict()
      .default({ startTime: '16:14', startDayLabel: 'Day 1' }),
    coldOpenVideoUrl: SafeSagaVideoUrl.optional(),
    openings: z.array(SagaOpeningRoute).max(8).optional(),
    commands: z.array(SagaSlashCommand).max(16).optional(),
    personaConfig: z
      .object({
        enabled: z.boolean().default(true),
        defaultName: cleanSingleLineText(1, 36).optional(),
        defaultRole: cleanSingleLineText(1, 140).optional(),
        defaultPortrait: AssetId.optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
export type SagaWorldBible = z.infer<typeof SagaWorldBible>

export const SagaCastVoice = z
  .object({
    id: Slug.max(40),
    name: cleanSingleLineText(1, 48),
    title: cleanSingleLineText(1, 64).optional(),
    archetype: cleanSingleLineText(2, 80),
    speechStyle: z.string().trim().min(4).max(1000),
    sampleLines: z.array(cleanSingleLineText(2, 180)).min(1).max(4),
    hiddenMotive: z.string().trim().min(4).max(1000),
    expressionAssets: z.record(z.string().min(1).max(32), z.string().min(1).max(120)),
    /** Pixel-locked eyes-closed cutout for natural human blinking on lead heroines. */
    blinkAssetId: z.string().min(1).max(120).optional(),
    /** Optional per-character TTS voice profile so routes never hardcode character names. */
    voiceId: z.string().min(1).max(40).optional(),
    voiceSpeed: z.number().min(0.75).max(1.4).optional(),
    /** Optional dialogue badge accent token stored with the character instead of UI code. */
    accentTone: SagaAccentTone.optional(),
  })
  .strict()
export type SagaCastVoice = z.infer<typeof SagaCastVoice>

export const SagaLoreEntry = z
  .object({
    id: Slug.max(48),
    keywords: z.array(cleanSingleLineText(1, 48)).min(1).max(12),
    content: z.string().trim().min(6).max(1024),
    priority: z.number().int().min(1).max(100).default(50),
  })
  .strict()
export type SagaLoreEntry = z.infer<typeof SagaLoreEntry>

export const SagaEventNode = z
  .object({
    id: Slug.max(48),
    kind: z.enum(['prologue', 'main', 'side', 'ending', 'side_ending']),
    act: z.number().int().min(0).max(8).default(1),
    title: cleanSingleLineText(2, 96),
    summary: cleanSingleLineText(2, 180).optional(),
    directorBrief: z.string().trim().min(12).max(1500),
    exitCriteria: z.string().trim().min(4).max(320),
    minTurnsInNode: z.number().int().min(0).max(10).default(2),
    maxTurnsInNode: z.number().int().min(1).max(50).default(6),
    defaultBackdrop: z.string().min(1).max(120),
    timeOfDay: SagaTimeOfDay.default('noon'),
    defaultBgmMood: SagaBgmMood.default('academy'),
    allowedCgIds: z.array(z.string().min(1).max(80)).max(15).default([]),
    featuredCastIds: z.array(Slug.max(40)).max(8).default([]),
    videoUrl: SafeSagaVideoUrl.optional(),
    endingTone: z.enum(['good', 'bad', 'funny', 'secret', 'true']).optional(),
  })
  .strict()
export type SagaEventNode = z.infer<typeof SagaEventNode>

export const SagaEventEdge = z
  .object({
    from: Slug.max(48),
    to: Slug.max(48),
    conditionHint: cleanSingleLineText(1, 140).optional(),
  })
  .strict()
export type SagaEventEdge = z.infer<typeof SagaEventEdge>

export const SagaEventCg = z
  .object({
    id: z.string().min(2).max(80),
    assetId: z.string().min(2).max(120),
    caption: cleanSingleLineText(4, 200),
    focalX: z.number().min(0).max(100).default(50),
    focalY: z.number().min(0).max(100).default(45),
    layout: z.enum(['cover', 'ambient-blur']).default('cover'),
  })
  .strict()
export type SagaEventCg = z.infer<typeof SagaEventCg>

export const SAGA_LIMITS = {
  castVoices: 30,
  lorebook: 100,
  eventNodes: 150,
  eventEdges: 400,
  eventCgs: 100,
  memoryNote: 3000,
  clipMinFrames: 4,
  clipMaxFrames: 60,
} as const

export const SagaSpec = z
  .object({
    worldBible: SagaWorldBible,
    castVoices: z.record(Slug.max(40), SagaCastVoice),
    lorebook: z.array(SagaLoreEntry).max(SAGA_LIMITS.lorebook).default([]),
    eventGraph: z
      .object({
        startNodeId: Slug.max(48),
        nodes: z.array(SagaEventNode).min(1).max(SAGA_LIMITS.eventNodes),
        edges: z.array(SagaEventEdge).max(SAGA_LIMITS.eventEdges).default([]),
      })
      .strict(),
    eventCgs: z.array(SagaEventCg).max(SAGA_LIMITS.eventCgs).default([]),
    coverTypography: SagaCoverTypography.optional(),
    presentation: SagaPresentation.optional(),
    romanceSubGenre: SagaRomanceSubGenre.optional(),
    sourceFormat: z
      .enum([
        'anime-vn',
        'webtoon',
        'chat-rp',
        'viral-shorts',
        'rpg-battle',
        'learning-lab',
        'mystery-escape',
        'party-social',
      ])
      .optional(),
  })
  .strict()
export type SagaSpec = z.infer<typeof SagaSpec>

export const ResolvedBeatMedia = z
  .object({
    backdropUrl: z.string().max(320).optional(),
    speakerUrl: z.string().max(320).optional(),
    speakerBlinkUrl: z.string().max(320).optional(),
    secondaryUrl: z.string().max(320).optional(),
    secondaryBlinkUrl: z.string().max(320).optional(),
    cgUrl: z.string().max(320).optional(),
    cgLayout: z.enum(['cover', 'ambient-blur']).optional(),
    focalX: z.number().min(0).max(100).optional(),
    focalY: z.number().min(0).max(100).optional(),
    videoUrl: SafeSagaVideoUrl.optional(),
  })
  .strict()
export type ResolvedBeatMedia = z.infer<typeof ResolvedBeatMedia>

export const ResolvedSagaFrame = z
  .object({
    frameIndex: z.number().int().min(1),
    eventNodeId: z.string().min(1).max(48),
    beat: MicroBeat,
    media: ResolvedBeatMedia,
  })
  .strict()
export type ResolvedSagaFrame = z.infer<typeof ResolvedSagaFrame>

export const SagaSessionState = z
  .object({
    sessionId: z.uuid(),
    storyId: Slug,
    currentNodeId: Slug.max(48),
    turnsInNode: z.number().int().min(0),
    unlockedNodes: z.array(Slug.max(48)),
    worldClockMin: z.number().int().min(0).max(1439),
    dayNumber: z.number().int().min(1),
    exp: z.number().int().min(0),
    rankLabel: z.string().min(1).max(16),
    affinities: z.record(z.string(), z.number().int().min(-100).max(100)),
    hudMeters: z.record(z.string(), z.number().int().min(0).max(999)).optional(),
    persona: SagaPersona,
    memoryNote: z.string().max(SAGA_LIMITS.memoryNote),
    storyRecap: z.array(z.string().max(160)).max(24).optional(),
    modelTier: SagaModelTier,
    frameCount: z.number().int().min(0),
    parentSessionId: z.uuid().nullable().optional(),
    forkFrameIndex: z.number().int().min(1).nullable().optional(),
  })
  .strict()
export type SagaSessionState = z.infer<typeof SagaSessionState>

export const SagaTurnRequest = z
  .object({
    locale: Locale.default('th'),
    contentLocale: z.string().min(2).max(16).optional(),
    sessionId: z.uuid().optional(),
    modelTier: SagaModelTier.optional(),
    ttsEnabled: z.boolean().optional(),
    memoryNote: z.string().max(SAGA_LIMITS.memoryNote).optional(),
    action: z.discriminatedUnion('kind', [
      z
        .object({
          kind: z.literal('start'),
          persona: SagaPersona.optional(),
          startNodeId: Slug.max(48).optional(),
        })
        .strict(),
      z
        .object({
          kind: z.literal('choice'),
          choiceId: z.string().min(1).max(48),
          label: cleanSingleLineText(1, 160),
        })
        .strict(),
      z
        .object({
          kind: z.literal('freeform'),
          text: z.string().trim().min(1).max(600),
        })
        .strict(),
    ]),
  })
  .strict()
export type SagaTurnRequest = z.infer<typeof SagaTurnRequest>

export const SagaTurnStreamEvent = z.discriminatedUnion('t', [
  z
    .object({
      t: z.literal('meta'),
      session: SagaSessionState,
      preloadUrls: z.array(z.string().max(320)).max(24),
      nodeTitle: z.string().max(120),
      eventProgress: z.object({ unlocked: z.number().int(), total: z.number().int() }).strict(),
    })
    .strict(),
  z
    .object({
      t: z.literal('beat'),
      frame: ResolvedSagaFrame,
    })
    .strict(),
  z
    .object({
      t: z.literal('turn_end'),
      session: SagaSessionState,
      choices: z.array(SagaChoice).max(4),
      unlockedNode: z
        .object({ id: z.string(), title: z.string(), kind: z.string() })
        .strict()
        .optional(),
      unlockedMediaCount: z.number().int().min(0),
      totalMediaCount: z.number().int().min(0),
      ending: z.object({ id: z.string(), title: z.string(), tone: z.string() }).strict().optional(),
      coinsCharged: z.number().int().min(0),
    })
    .strict(),
  z
    .object({
      t: z.literal('error'),
      code: z.string().max(64),
      message: z.string().max(300),
      refunded: z.boolean().optional(),
    })
    .strict(),
])
export type SagaTurnStreamEvent = z.infer<typeof SagaTurnStreamEvent>

export const SagaForkRequest = z
  .object({
    sessionId: z.uuid(),
    frameIndex: z.number().int().min(1),
  })
  .strict()
export type SagaForkRequest = z.infer<typeof SagaForkRequest>

export const CreateFrameClipRequest = z
  .object({
    sessionId: z.uuid(),
    startFrame: z.number().int().min(1),
    endFrame: z.number().int().min(1),
    title: cleanSingleLineText(1, 60),
    caption: z.string().trim().max(500).default(''),
    coverFrameIndex: z.number().int().min(0).default(0),
    isPublic: z.boolean().default(true),
  })
  .strict()
export type CreateFrameClipRequest = z.infer<typeof CreateFrameClipRequest>

export const FrameClipItem = z
  .object({
    id: z.uuid(),
    authorId: z.string(),
    creatorId: z.uuid().nullable(),
    authorName: z.string(),
    authorHandle: z.string().nullable().optional(),
    storyKind: z.enum(['catalog', 'story']),
    storyId: z.string(),
    title: z.string(),
    caption: z.string(),
    framesSnapshot: z.array(ResolvedSagaFrame).min(1).max(SAGA_LIMITS.clipMaxFrames),
    coverFrameIndex: z.number().int().min(0),
    isPublic: z.boolean(),
    heartsCount: z.number().int().min(0),
    viewsCount: z.number().int().min(0),
    isHearted: z.boolean().optional(),
    createdAt: z.string(),
  })
  .strict()
export type FrameClipItem = z.infer<typeof FrameClipItem>

export interface SagaGraphAuditIssue {
  severity: 'error' | 'warning'
  code: string
  at: string
  message: string
}

export interface SagaGraphAudit {
  ok: boolean
  nodeCount: number
  edgeCount: number
  endingCount: number
  reachableNodes: number
  issues: SagaGraphAuditIssue[]
}

/** Deterministic author-time quality gate shared by MCP, Studio Chat AI, and CI tests. */
export function auditSagaGraph(spec: SagaSpec): SagaGraphAudit {
  const issues: SagaGraphAuditIssue[] = []
  const nodeMap = new Map(spec.eventGraph.nodes.map((n) => [n.id, n]))
  const cgSet = new Set(spec.eventCgs.map((c) => c.id))
  const castSet = new Set(Object.keys(spec.castVoices))

  if (!nodeMap.has(spec.eventGraph.startNodeId)) {
    issues.push({
      severity: 'error',
      code: 'MISSING_START_NODE',
      at: spec.eventGraph.startNodeId,
      message: `startNodeId "${spec.eventGraph.startNodeId}" does not exist in eventGraph.nodes`,
    })
  }

  const adj = new Map<string, string[]>()
  for (const edge of spec.eventGraph.edges) {
    if (!nodeMap.has(edge.from)) {
      issues.push({
        severity: 'error',
        code: 'DANGLING_EDGE_FROM',
        at: edge.from,
        message: `Edge references missing source node "${edge.from}"`,
      })
    }
    if (!nodeMap.has(edge.to)) {
      issues.push({
        severity: 'error',
        code: 'DANGLING_EDGE_TO',
        at: edge.to,
        message: `Edge references missing target node "${edge.to}"`,
      })
    }
    const list = adj.get(edge.from) ?? []
    list.push(edge.to)
    adj.set(edge.from, list)
  }

  // BFS reachability from startNodeId (and any prologue entry nodes)
  const visited = new Set<string>()
  const queue: string[] = []
  if (nodeMap.has(spec.eventGraph.startNodeId)) {
    visited.add(spec.eventGraph.startNodeId)
    queue.push(spec.eventGraph.startNodeId)
  }
  for (const node of spec.eventGraph.nodes) {
    if (node.kind === 'prologue' && !visited.has(node.id)) {
      visited.add(node.id)
      queue.push(node.id)
    }
  }
  while (queue.length > 0) {
    const cur = queue.shift()
    if (!cur) break
    for (const nxt of adj.get(cur) ?? []) {
      if (nodeMap.has(nxt) && !visited.has(nxt)) {
        visited.add(nxt)
        queue.push(nxt)
      }
    }
  }

  let endingCount = 0
  for (const node of spec.eventGraph.nodes) {
    if (node.kind === 'ending') endingCount += 1
    if (!visited.has(node.id)) {
      issues.push({
        severity: 'error',
        code: 'UNREACHABLE_NODE',
        at: node.id,
        message: `Event node "${node.id}" (${node.title}) is unreachable from prologue/start`,
      })
    }
    if (node.kind !== 'ending' && (adj.get(node.id)?.length ?? 0) === 0) {
      issues.push({
        severity: 'error',
        code: 'DEAD_END_NODE',
        at: node.id,
        message: `Non-ending node "${node.id}" has zero outgoing edges`,
      })
    }
    if (node.minTurnsInNode > node.maxTurnsInNode) {
      issues.push({
        severity: 'error',
        code: 'INVALID_TURN_BOUNDS',
        at: node.id,
        message: `Node "${node.id}" has minTurnsInNode (${node.minTurnsInNode}) > maxTurnsInNode (${node.maxTurnsInNode})`,
      })
    }
    for (const cgId of node.allowedCgIds) {
      if (!cgSet.has(cgId)) {
        issues.push({
          severity: 'warning',
          code: 'UNKNOWN_CG_ID',
          at: node.id,
          message: `Node "${node.id}" allows unknown cgId "${cgId}"`,
        })
      }
    }
    for (const castId of node.featuredCastIds) {
      if (!castSet.has(castId)) {
        issues.push({
          severity: 'warning',
          code: 'UNKNOWN_CAST_VOICE',
          at: node.id,
          message: `Node "${node.id}" references cast "${castId}" missing from castVoices`,
        })
      }
    }
  }

  if (endingCount === 0) {
    issues.push({
      severity: 'error',
      code: 'NO_ENDINGS',
      at: 'eventGraph',
      message: 'Saga must contain at least one ending node',
    })
  }

  for (const opening of spec.worldBible.openings ?? []) {
    if (!nodeMap.has(opening.startNodeId)) {
      issues.push({
        severity: 'error',
        code: 'INVALID_OPENING_START_NODE',
        at: opening.id,
        message: `Opening route "${opening.id}" references missing startNodeId "${opening.startNodeId}"`,
      })
    }
  }

  const seenCommands = new Set<string>()
  for (const cmd of spec.worldBible.commands ?? []) {
    const key = cmd.command.toLowerCase()
    if (seenCommands.has(key)) {
      issues.push({
        severity: 'warning',
        code: 'DUPLICATE_SLASH_COMMAND',
        at: cmd.command,
        message: `Duplicate slash command "${cmd.command}"`,
      })
    }
    seenCommands.add(key)
  }

  return {
    ok: !issues.some((i) => i.severity === 'error'),
    nodeCount: spec.eventGraph.nodes.length,
    edgeCount: spec.eventGraph.edges.length,
    endingCount,
    reachableNodes: visited.size,
    issues,
  }
}

export function rankForExp(exp: number): string {
  if (exp >= 500) return 'EX'
  if (exp >= 320) return 'S'
  if (exp >= 200) return 'A'
  if (exp >= 110) return 'B'
  if (exp >= 45) return 'C'
  return 'D'
}
