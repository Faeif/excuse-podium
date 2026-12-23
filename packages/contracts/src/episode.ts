import { z } from 'zod'
import { cleanSingleLineText } from './player.ts'
import { Slug } from './scenario.ts'

export const ALLOWED_CREATE_BACKDROPS = [
  'backdrop.classroom-r301',
  'backdrop.dorm-night',
  'backdrop.rooftop-mookata',
  'backdrop.office-meeting',
  'backdrop.fantasy-throne',
] as const

export const ALLOWED_CREATE_PORTRAITS = [
  'avatar.f1-creator',
  'avatar.f2-cafe',
  'avatar.f3-scholar',
  'avatar.f4-chaotic',
  'avatar.m1-eng',
  'avatar.m2-street',
  'avatar.m3-sporty',
  'avatar.m4-biz',
  'avatar.u1-highschool',
  'avatar.u2-sleepy',
  'avatar.x1-cat',
  'avatar.x2-bot',
] as const

export const CREATE_TEXT_LIMITS = {
  idea: 300,
  title: 80,
  tagline: 140,
  situation: 240,
  name: 40,
  bio: 160,
  hiddenLore: 1000,
  directorNote: 160,
} as const

export const REMIX_POLICIES = ['off', 'template', 'full'] as const
/** Controls how an episode may be remixed without leaking secret endings (`template` strips secrets server-side). */
export const RemixPolicy = z.enum(REMIX_POLICIES)
export type RemixPolicy = z.infer<typeof RemixPolicy>

export const STORY_BLOCK_KINDS = ['narrator', 'scene', 'interlude', 'branch', 'ending'] as const
export const StoryBlockKind = z.enum(STORY_BLOCK_KINDS)
export type StoryBlockKind = z.infer<typeof StoryBlockKind>

export const SCENE_INPUT_MODES = [
  'simultaneous_clip',
  'live_turn',
  'ai_dialogue',
  'chain_turn',
] as const
export const SceneInputMode = z.enum(SCENE_INPUT_MODES)
export type SceneInputMode = z.infer<typeof SceneInputMode>

export const MeterScope = z.enum(['per_player', 'shared', 'per_team'])
export type MeterScope = z.infer<typeof MeterScope>

export const MeterDirection = z.enum(['higher_wins', 'lower_wins'])
export type MeterDirection = z.infer<typeof MeterDirection>

export const MeterSpec = z
  .object({
    id: Slug,
    label: cleanSingleLineText(1, 40),
    scope: MeterScope,
    direction: MeterDirection,
    start: z.number().int(),
    min: z.number().int(),
    max: z.number().int(),
    carryOver: z.boolean(),
    secretUnlockAt: z.number().int().optional(),
  })
  .strict()
  .refine(
    (m) =>
      m.min <= m.start &&
      m.start <= m.max &&
      m.min < m.max &&
      (m.secretUnlockAt === undefined || (m.min <= m.secretUnlockAt && m.secretUnlockAt <= m.max)),
    {
      message:
        'meter bounds must satisfy min <= start <= max, min < max, and secretUnlockAt within [min, max]',
    },
  )
export type MeterSpec = z.infer<typeof MeterSpec>

export const StoryCarryOver = z
  .object({
    meters: z
      .record(Slug, z.number().finite())
      .refine((m) => Object.keys(m).length <= 8, { message: 'meters exceeds max 8 keys' }),
    items: z.array(cleanSingleLineText(1, 40)).max(2),
    memoryQuotes: z.array(cleanSingleLineText(1, 140)).max(3),
    secretsUnlocked: z.array(Slug).max(8),
  })
  .strict()
export type StoryCarryOver = z.infer<typeof StoryCarryOver>

export const EndingCondition = z
  .object({
    meterId: Slug.optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    requiredItem: cleanSingleLineText(1, 40).optional(),
  })
  .strict()
  .superRefine((c, ctx) => {
    const hasMin = c.min !== undefined
    const hasMax = c.max !== undefined
    const hasMeter = c.meterId !== undefined
    if (!hasMeter && c.requiredItem === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'ending condition must specify meterId or requiredItem',
      })
    }
    if ((hasMin || hasMax) && !hasMeter) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'min/max requires meterId',
      })
    }
    if (hasMeter && !hasMin && !hasMax) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'meterId requires at least one of min or max',
      })
    }
    if (hasMin && hasMax && (c.min as number) > (c.max as number)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'min cannot exceed max',
      })
    }
  })
export type EndingCondition = z.infer<typeof EndingCondition>

export const EndingRule = z
  .object({
    endingId: Slug,
    priority: z.number().int().nonnegative(),
    condition: EndingCondition.nullable(),
  })
  .strict()
export type EndingRule = z.infer<typeof EndingRule>

export const StoryBlockNode = z
  .object({
    id: Slug,
    kind: StoryBlockKind,
    nextBlockIds: z.array(Slug).max(2),
    stageId: Slug.optional(),
    inputMode: SceneInputMode.optional(),
  })
  .strict()
export type StoryBlockNode = z.infer<typeof StoryBlockNode>

export const EpisodeRunState = z
  .object({
    episodeId: Slug,
    currentBlockId: Slug,
    currentBlockKind: StoryBlockKind,
    visitedBlockIds: z.array(Slug).min(1).max(16),
    carryOver: StoryCarryOver,
    unlockedEndingId: Slug.nullable(),
  })
  .strict()
export type EpisodeRunState = z.infer<typeof EpisodeRunState>

export interface ReachabilityResult {
  valid: boolean
  errors: string[]
  reachableEndings: string[]
  deadEndBlockIds: string[]
}

export function validateEpisodeReachability(blocks: readonly StoryBlockNode[]): ReachabilityResult {
  const errors: string[] = []
  const start = blocks[0]
  if (!start) {
    return {
      valid: false,
      errors: ['episode must contain at least one block'],
      reachableEndings: [],
      deadEndBlockIds: [],
    }
  }

  const byId = new Map<string, StoryBlockNode>()
  for (const b of blocks) {
    if (byId.has(b.id)) {
      errors.push(`duplicate block id: ${b.id}`)
    } else {
      byId.set(b.id, b)
    }
  }

  if (blocks.length > 16) {
    errors.push(`too many blocks: ${blocks.length} (max 16)`)
  }

  const sceneCount = blocks.filter((b) => b.kind === 'scene').length
  if (sceneCount > 5) errors.push(`too many scene blocks: ${sceneCount} (max 5)`)

  const branchCount = blocks.filter((b) => b.kind === 'branch').length
  if (branchCount > 1) errors.push(`too many branch blocks: ${branchCount} (max 1)`)

  const endings = blocks.filter((b) => b.kind === 'ending')
  if (endings.length === 0) errors.push('episode must contain at least one ending block')

  for (const b of blocks) {
    const uniqueTargets = new Set(b.nextBlockIds)
    if (uniqueTargets.size !== b.nextBlockIds.length) {
      errors.push(`block ${b.id} has duplicate nextBlockIds`)
    }
    if (b.kind === 'ending' && b.nextBlockIds.length > 0) {
      errors.push(`ending block ${b.id} must not have outgoing transitions`)
    }
    if (b.kind !== 'ending' && b.nextBlockIds.length === 0) {
      errors.push(`non-ending block ${b.id} is a dead end`)
    }
    if (b.kind === 'branch' && uniqueTargets.size !== 2) {
      errors.push(`branch block ${b.id} must have exactly 2 distinct targets`)
    }
    if (b.kind !== 'branch' && b.kind !== 'ending' && b.nextBlockIds.length > 1) {
      const allTargetsAreEndings = b.nextBlockIds.every((t) => byId.get(t)?.kind === 'ending')
      if (!allTargetsAreEndings) {
        errors.push(`non-branch block ${b.id} may only fan out to ending blocks`)
      }
    }
    for (const target of b.nextBlockIds) {
      if (!byId.has(target)) errors.push(`block ${b.id} points to unknown target ${target}`)
    }
  }

  const state = new Map<string, 0 | 1 | 2>()
  let hasCycle = false
  const dfs = (id: string): void => {
    state.set(id, 1)
    const node = byId.get(id)
    if (node) {
      for (const next of node.nextBlockIds) {
        if (!byId.has(next)) continue
        const s = state.get(next) ?? 0
        if (s === 1) {
          hasCycle = true
        } else if (s === 0) {
          dfs(next)
        }
      }
    }
    state.set(id, 2)
  }

  dfs(start.id)
  const reachableFromStart = new Set(
    [...state.entries()].filter(([, s]) => s === 2).map(([id]) => id),
  )

  for (const b of blocks) {
    if (!reachableFromStart.has(b.id)) {
      errors.push(`block ${b.id} is unreachable from start block ${start.id}`)
    }
    if ((state.get(b.id) ?? 0) === 0) {
      dfs(b.id)
    }
  }

  if (hasCycle) errors.push('episode graph contains a cycle')

  const reachableEndings = endings.filter((e) => reachableFromStart.has(e.id)).map((e) => e.id)

  // Reverse-BFS from every ending node to prove every block can reach an ending
  const reverseAdj = new Map<string, string[]>()
  for (const b of blocks) {
    for (const target of b.nextBlockIds) {
      if (!byId.has(target)) continue
      const parents = reverseAdj.get(target) ?? []
      parents.push(b.id)
      reverseAdj.set(target, parents)
    }
  }
  const canReachEnding = new Set<string>(endings.map((e) => e.id))
  const revQueue = [...canReachEnding]
  while (revQueue.length > 0) {
    const cur = revQueue.shift()
    if (!cur) continue
    for (const parent of reverseAdj.get(cur) ?? []) {
      if (!canReachEnding.has(parent)) {
        canReachEnding.add(parent)
        revQueue.push(parent)
      }
    }
  }
  const deadEndBlockIds = blocks.filter((b) => !canReachEnding.has(b.id)).map((b) => b.id)
  for (const id of deadEndBlockIds) {
    const msg = `block ${id} cannot reach any ending`
    if (!errors.some((e) => e.includes(id))) {
      errors.push(msg)
    }
  }

  return { valid: errors.length === 0, errors, reachableEndings, deadEndBlockIds }
}

/** Layer a Story Board DAG into topological columns via Kahn's algorithm. */
export function computeStoryBoardLayers(blocks: readonly StoryBlockNode[]): StoryBlockNode[][] {
  if (blocks.length === 0) return []
  const byId = new Map<string, StoryBlockNode>()
  const inDegree = new Map<string, number>()
  for (const b of blocks) {
    byId.set(b.id, b)
    inDegree.set(b.id, 0)
  }
  for (const b of blocks) {
    for (const next of b.nextBlockIds) {
      if (byId.has(next)) {
        inDegree.set(next, (inDegree.get(next) ?? 0) + 1)
      }
    }
  }

  const layers: StoryBlockNode[][] = []
  const placed = new Set<string>()
  let frontier = blocks.filter((b) => (inDegree.get(b.id) ?? 0) === 0)

  while (frontier.length > 0) {
    layers.push(frontier)
    const nextFrontier: StoryBlockNode[] = []
    for (const node of frontier) {
      placed.add(node.id)
      for (const target of node.nextBlockIds) {
        if (!byId.has(target) || placed.has(target)) continue
        const nextDeg = (inDegree.get(target) ?? 1) - 1
        inDegree.set(target, nextDeg)
        if (nextDeg === 0) {
          const targetNode = byId.get(target)
          if (targetNode) nextFrontier.push(targetNode)
        }
      }
    }
    frontier = nextFrontier
  }

  const remaining = blocks.filter((b) => !placed.has(b.id))
  if (remaining.length > 0) layers.push(remaining)
  return layers
}

const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/
const SAFE_AUDIO_STORAGE_KEY_RE = /^[a-zA-Z0-9][a-zA-Z0-9/_\-.]{0,255}$/
const LOCALE_CODE_RE = /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/

/**
 * Safely extract an 11-char YouTube video ID from standard watch, youtu.be, shorts, or embed URLs.
 * Rejects non-YouTube hosts and malformed/injection strings.
 */
export function parseYouTubeVideoId(raw: string): string | null {
  const trimmed = raw.trim()
  if (YOUTUBE_VIDEO_ID_RE.test(trimmed)) return trimmed
  try {
    const url = new URL(trimmed)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    let candidate: string | null = null
    if (host === 'youtu.be') {
      candidate = url.pathname.split('/').filter(Boolean)[0] ?? null
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      if (url.pathname === '/watch') {
        candidate = url.searchParams.get('v')
      } else {
        const parts = url.pathname.split('/').filter(Boolean)
        if (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') {
          candidate = parts[1] ?? null
        }
      }
    }
    return candidate && YOUTUBE_VIDEO_ID_RE.test(candidate) ? candidate : null
  } catch {
    return null
  }
}

export const EpisodeBgmSpec = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('preset'),
      assetId: Slug,
      title: cleanSingleLineText(1, 60),
      defaultVolume: z.number().min(0).max(1).default(0.45),
    })
    .strict(),
  z
    .object({
      kind: z.literal('youtube'),
      videoId: z.string().regex(YOUTUBE_VIDEO_ID_RE, 'invalid YouTube videoId'),
      title: cleanSingleLineText(1, 80),
      startSeconds: z.number().int().min(0).max(3600).default(0),
      defaultVolume: z.number().min(0).max(1).default(0.4),
      fallbackPresetId: Slug.optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('uploaded'),
      storageKey: z
        .string()
        .regex(SAFE_AUDIO_STORAGE_KEY_RE, 'invalid storage key')
        .refine((k) => !k.includes('..'), { message: 'path traversal rejected' }),
      title: cleanSingleLineText(1, 80),
      defaultVolume: z.number().min(0).max(1).default(0.45),
    })
    .strict(),
])
export type EpisodeBgmSpec = z.infer<typeof EpisodeBgmSpec>

/** Cached lazy localization overlay so UGC episodes authored in any language play globally. */
export const LocalizedEpisodeOverlay = z
  .object({
    episodeId: Slug,
    sourceLocale: z.string().regex(LOCALE_CODE_RE),
    targetLocale: z.string().regex(LOCALE_CODE_RE),
    sourceHash: z.string().regex(/^[a-f0-9]{16,64}$/),
    title: cleanSingleLineText(1, 80),
    tagline: cleanSingleLineText(1, 140),
    situation: cleanSingleLineText(1, 240),
    mustWords: z.array(cleanSingleLineText(1, 40)).max(6).default([]),
    bannedWords: z.array(cleanSingleLineText(1, 40)).max(6).default([]),
    castDisplayNames: z.record(Slug, cleanSingleLineText(1, 40)).default({}),
  })
  .strict()
export type LocalizedEpisodeOverlay = z.infer<typeof LocalizedEpisodeOverlay>
