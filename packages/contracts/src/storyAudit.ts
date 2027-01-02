import { z } from 'zod'
import { type CreatedStory, DisplayViewMode, StylePresetId, VisualDna } from './createdStory.ts'
import { findStoryProblems } from './createdStoryCheck.ts'
import { unreachedEndings } from './createdStoryPlay.ts'
import { Locale } from './scenario.ts'
import { SoulConfig } from './soulConfig.ts'

export const BUILD_PACKAGE_IDS = [
  'manual',
  'procedural',
  'quick-2d',
  'custom-ref',
  'epic-saga',
] as const
export const BuildPackageId = z.enum(BUILD_PACKAGE_IDS)
export type BuildPackageId = z.infer<typeof BuildPackageId>

export interface BuildPackageSpec {
  id: BuildPackageId
  baseCoins: number
  targetNodes: number
  includedCast: number
  includedCgs: number
  usesProcedural: boolean
}

export const BUILD_PACKAGES: Record<BuildPackageId, BuildPackageSpec> = {
  manual: {
    id: 'manual',
    baseCoins: 0,
    targetNodes: 1,
    includedCast: 1,
    includedCgs: 0,
    usesProcedural: false,
  },
  procedural: {
    id: 'procedural',
    baseCoins: 30,
    targetNodes: 10,
    includedCast: 2,
    includedCgs: 0,
    usesProcedural: true,
  },
  'quick-2d': {
    id: 'quick-2d',
    baseCoins: 100,
    targetNodes: 10,
    includedCast: 2,
    includedCgs: 1,
    usesProcedural: false,
  },
  'custom-ref': {
    id: 'custom-ref',
    baseCoins: 220,
    targetNodes: 16,
    includedCast: 3,
    includedCgs: 2,
    usesProcedural: false,
  },
  'epic-saga': {
    id: 'epic-saga',
    baseCoins: 450,
    targetNodes: 36,
    includedCast: 4,
    includedCgs: 4,
    usesProcedural: false,
  },
}

export const ADDON_COINS = {
  extraCast: 25,
  extraCg: 15,
  customBackdrop: 15,
  cutsceneClip: 35,
  expressionSet4: 45,
  singleAsset: 15,
  expandArc6: 25,
} as const

export const StoryBuildJobRequest = z
  .object({
    storyId: z.string().uuid().optional(),
    idempotencyKey: z.string().min(4).max(80),
    mode: z
      .enum(['instant', 'planned', 'expand_arc', 'polish', 'prompt_import'])
      .default('instant'),
    packageId: BuildPackageId.default('quick-2d'),
    isSoulOnly: z.boolean().default(false),
    locale: Locale.default('th'),
    genre: z.string().min(1).max(40).default('romance'),
    audience: z.enum(['female', 'male', 'all']).default('all'),
    viewMode: DisplayViewMode.default('drama'),
    stylePreset: StylePresetId.default('webtoon-sharp'),
    prompt: z.string().trim().min(3).max(7000),
    prologueHint: z.string().trim().max(4000).optional(),
    referenceAssetIds: z.array(z.string().max(160)).max(8).default([]),
    visualDna: VisualDna.optional(),
    extraCast: z.number().int().min(0).max(12).default(0),
    extraCgs: z.number().int().min(0).max(12).default(0),
    customBackdrops: z.number().int().min(0).max(20).default(0),
    includeCutscene: z.boolean().default(false),
    /** Optional gameplay mechanic focus (story VN, mystery w/ phone+evidence, RPG+minigame, party). */
    gameplayStyle: z.enum(['story', 'mystery-phone', 'rpg-minigame', 'party']).optional(),
    /** Optional procedural renderer preference when using procedural-3d style or procedural package. */
    proceduralSubStyle: z.enum(['pixel-2d', 'stickman-2d', 'blocky-3d', 'custom-rig']).optional(),
    /** Optional Khui-AI-grade Soul Advanced configuration passed from /create in Soul mode. */
    soulConfig: SoulConfig.optional(),
    /** For expand_arc mode: leaf node id to branch from. */
    fromNodeId: z.string().max(64).optional(),
  })
  .strict()
export type StoryBuildJobRequest = z.infer<typeof StoryBuildJobRequest>

export function quoteBuildCoins(
  input: Pick<
    StoryBuildJobRequest,
    | 'packageId'
    | 'extraCast'
    | 'extraCgs'
    | 'customBackdrops'
    | 'includeCutscene'
    | 'mode'
    | 'isSoulOnly'
  >,
): number {
  if (input.mode === 'expand_arc') return ADDON_COINS.expandArc6
  if (input.mode === 'polish') return ADDON_COINS.singleAsset
  if (input.mode === 'prompt_import' && input.packageId === 'manual') return 0
  const base = BUILD_PACKAGES[input.packageId].baseCoins
  if (base === 0) return 0
  const soulDiscount = input.isSoulOnly && input.packageId === 'quick-2d' ? 50 : 0
  return Math.max(
    0,
    base -
      soulDiscount +
      (input.extraCast ?? 0) * ADDON_COINS.extraCast +
      (input.extraCgs ?? 0) * ADDON_COINS.extraCg +
      (input.customBackdrops ?? 0) * ADDON_COINS.customBackdrop +
      (input.includeCutscene ? ADDON_COINS.cutsceneClip : 0),
  )
}

export const BUILD_JOB_STAGES = [
  'outline',
  'cast_anchors',
  'art_factory',
  'act_scripts',
  'voice_pair',
  'quality_audit',
  'done',
] as const
export type BuildJobStage = (typeof BUILD_JOB_STAGES)[number]

export interface BuildTrackProgress {
  stage: BuildJobStage
  status: 'pending' | 'running' | 'done' | 'skipped' | 'failed'
  detail?: string | undefined
}

export interface StoryBuildJobSnapshot {
  id: string
  storyId: string
  mode: StoryBuildJobRequest['mode']
  packageId: BuildPackageId
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'
  stage: BuildJobStage
  quotedCoins: number
  settledCoins: number
  tracks: BuildTrackProgress[]
  productionScore?: number | undefined
  errorCode?: string | null | undefined
  updatedAt: string
}

export interface ProductionAuditCheck {
  id: 'graph' | 'visuals' | 'depth' | 'audio' | 'safety'
  points: number
  maxPoints: number
  ok: boolean
  detail: string
}

export interface ProductionAuditReport {
  score: number
  tier: 'unlisted' | 'explore' | 'featured'
  aiAuditPassed: boolean
  checks: ProductionAuditCheck[]
  missingPolish: string[]
}

/**
 * Pure deterministic Production Score (0–100) rubric shared by Studio UI, AI Co-Director,
 * MCP `prepare_publish_story`, and backend publish gate (`readyToPublish`).
 */
export function evaluateProductionQuality(
  story: CreatedStory,
  opts?: { playtestPassed?: boolean | undefined; safetyPassed?: boolean | undefined },
): ProductionAuditReport {
  const isSoul = Boolean(story.presentation?.isSoulOnly || story.format === 'chat-rp')
  const problems = findStoryProblems(story)
  let unreached: string[] = []
  if (!isSoul && problems.length === 0) {
    try {
      unreached = unreachedEndings(story) ?? []
    } catch {
      unreached = []
    }
  }
  const sagaNodes = story.saga?.eventGraph.nodes ?? []
  const sagaEdges = story.saga?.eventGraph.edges ?? []
  const nodeCount = Math.max(story.scenes.length, sagaNodes.length)

  // 1. Graph & Playability (30 pts)
  let graphPts = 0
  if (problems.length === 0) graphPts += 18
  if (unreached.length === 0) graphPts += 6
  if (opts?.playtestPassed !== false) graphPts += 6
  const graphOk = problems.length === 0 && (isSoul || unreached.length === 0)

  // 2. Visual Presentation (25 pts)
  const hasCover = Boolean(
    story.cover?.backdrop || (story.galleryCovers?.length ?? 0) > 0 || story.scenes[0]?.backdrop,
  )
  const castWithArt = story.cast.filter((c) => Boolean(c.portrait)).length
  const hasFullCastArt = story.cast.length > 0 && castWithArt === story.cast.length
  const hasExpressions =
    story.cast.some((c) => Object.keys(c.outfitSprites ?? {}).length > 0) ||
    Object.values(story.saga?.castVoices ?? {}).some(
      (v) => Object.keys(v.expressionAssets ?? {}).length >= 2,
    )
  let visualPts = 0
  if (hasCover) visualPts += 10
  if (hasFullCastArt) visualPts += 10
  if (hasExpressions || story.cast.some((c) => c.visual && c.visual.kind !== 'portrait')) {
    visualPts += 5
  }

  // 3. Depth & Pacing (20 pts)
  const hasGoodDepth = isSoul ? story.cast.some((c) => c.about.length >= 20) : nodeCount >= 6
  const hasBranching =
    isSoul ||
    sagaEdges.length >= Math.max(2, nodeCount - 1) ||
    story.scenes.some((s) => s.after.kind === 'ask' && s.after.options.length >= 2)
  const hasMultipleEndings = isSoul || story.endings.length >= 2
  let depthPts = 0
  if (hasGoodDepth) depthPts += 8
  else if (nodeCount >= 3) depthPts += 4
  if (hasBranching) depthPts += 6
  if (hasMultipleEndings) depthPts += 6

  // 4. Audio & Polish (15 pts)
  const hasVoices =
    story.cast.some((c) => Boolean(c.voice)) || Object.keys(story.saga?.castVoices ?? {}).length > 0
  const hasMeta = Boolean(story.title.trim() && (story.synopsis?.trim() || story.tagline.trim()))
  const hasGenre = Boolean(story.genre || story.mood || story.format)
  let audioPts = 0
  if (hasVoices) audioPts += 6
  if (hasMeta) audioPts += 5
  if (hasGenre) audioPts += 4

  // 5. Safety & Compliance (10 pts)
  const safetyOk = opts?.safetyPassed !== false
  const safetyPts = safetyOk ? 10 : 0

  const score = Math.min(100, graphPts + visualPts + depthPts + audioPts + safetyPts)
  const missingPolish: string[] = []
  if (!hasCover) missingPolish.push('cover')
  if (!hasVoices) missingPolish.push('voices')
  if (!hasMeta) missingPolish.push('synopsis')
  if (!hasGenre) missingPolish.push('genre')
  if (!hasGoodDepth) missingPolish.push('depth')
  if (!graphOk) missingPolish.push('graph')

  const checks: ProductionAuditCheck[] = [
    {
      id: 'graph',
      points: graphPts,
      maxPoints: 30,
      ok: graphOk,
      detail: graphOk
        ? `${nodeCount} nodes verified`
        : `${problems.length} structural issues, ${unreached.length} unreachable endings`,
    },
    {
      id: 'visuals',
      points: visualPts,
      maxPoints: 25,
      ok: visualPts >= 20,
      detail: `${castWithArt}/${story.cast.length} cast art, cover=${hasCover ? 'ok' : 'missing'}`,
    },
    {
      id: 'depth',
      points: depthPts,
      maxPoints: 20,
      ok: depthPts >= 14,
      detail: `${nodeCount} nodes, ${story.endings.length} endings`,
    },
    {
      id: 'audio',
      points: audioPts,
      maxPoints: 15,
      ok: audioPts >= 11,
      detail: `voices=${hasVoices ? 'ok' : 'missing'}, meta=${hasMeta ? 'ok' : 'missing'}`,
    },
    {
      id: 'safety',
      points: safetyPts,
      maxPoints: 10,
      ok: safetyOk,
      detail: safetyOk ? 'policy check passed' : 'needs policy review',
    },
  ]

  const tier: ProductionAuditReport['tier'] =
    score >= 90 ? 'featured' : score >= 75 ? 'explore' : 'unlisted'

  return {
    score,
    tier,
    aiAuditPassed: problems.length === 0 && safetyOk && score >= 60,
    checks,
    missingPolish,
  }
}
