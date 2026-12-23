import { randomUUID } from 'node:crypto'
import {
  ALLOWED_CREATE_BACKDROPS,
  ALLOWED_CREATE_PORTRAITS,
  CREATE_TEXT_LIMITS,
  computeStoryBoardLayers,
  Locale,
  Slug,
  StoryBlockNode,
  validateEpisodeReachability,
} from '@ep/contracts'
import type { Hono } from 'hono'
import { z } from 'zod'
import { writeEpisodeDraft } from '../domain/episodeDraft.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import type { Logger } from '../lib/logger.ts'

const PG_BLOCKLIST_RE =
  /(?:porn|nsfw|nude|gore|suicide|self[- ]?harm|kill\s+yourself|ฆ่าตัวตาย|ลามก|โป๊(?!ะ)|เปลือย)/i
const PROMPT_INJECTION_RE =
  /(?:ignore\s+(?:all\s+)?(?:previous|prior)\s+instructions|system\s*prompt|you\s+are\s+now\s+|developer\s+mode|jailbreak)/i

const DraftPromptRequest = z
  .object({
    idea: z.string().trim().min(4).max(CREATE_TEXT_LIMITS.idea),
    locale: Locale.default('th'),
  })
  .strict()

const DraftCastSchema = z
  .object({
    id: Slug,
    name: z.string().trim().min(1).max(CREATE_TEXT_LIMITS.name),
    role: z.enum(['lead', 'bubble']),
    bio: z.string().trim().min(4).max(CREATE_TEXT_LIMITS.bio),
    portraitAssetId: z.enum(ALLOWED_CREATE_PORTRAITS),
  })
  .strict()

export const EpisodePublishRequest = z
  .object({
    id: Slug.optional(),
    title: z.string().trim().min(2).max(CREATE_TEXT_LIMITS.title),
    tagline: z.string().trim().min(4).max(CREATE_TEXT_LIMITS.tagline),
    situation: z.string().trim().min(8).max(CREATE_TEXT_LIMITS.situation),
    locale: Locale.default('th'),
    backdropAssetId: z.enum(ALLOWED_CREATE_BACKDROPS),
    cast: z.array(DraftCastSchema).length(3),
    blocks: z.array(StoryBlockNode).min(2).max(16),
    blockTitles: z.record(Slug, z.string().trim().min(1).max(CREATE_TEXT_LIMITS.title)).default({}),
  })
  .strict()

export type PublishedEpisodeRecord = z.infer<typeof EpisodePublishRequest> & {
  id: string
  ownerUserId: string
  status: 'published'
  shareUrl: string
  createdAt: string
}

export interface EpisodeDraftStore {
  savePublished(record: PublishedEpisodeRecord): Promise<PublishedEpisodeRecord>
  listByOwner(ownerUserId: string): Promise<PublishedEpisodeRecord[]>
  getById(id: string): Promise<PublishedEpisodeRecord | null>
}

export class InMemoryEpisodeDraftStore implements EpisodeDraftStore {
  private readonly items = new Map<string, PublishedEpisodeRecord>()

  async savePublished(record: PublishedEpisodeRecord): Promise<PublishedEpisodeRecord> {
    this.items.set(record.id, record)
    return record
  }

  async listByOwner(ownerUserId: string): Promise<PublishedEpisodeRecord[]> {
    return [...this.items.values()].filter((r) => r.ownerUserId === ownerUserId)
  }

  async getById(id: string): Promise<PublishedEpisodeRecord | null> {
    return this.items.get(id) ?? null
  }
}

export type CreateRouteDeps = {
  env: ApiEnv
  getAuthUserId?: (req: Request) => Promise<string | null>
  draftStore?: EpisodeDraftStore
  fetchFn?: typeof fetch
  logger?: Logger
  draftLimiter?: SlidingWindowLimiter
}

function checkSafeText(text: string): 'PG_VIOLATION' | 'PROMPT_INJECTION' | null {
  if (PG_BLOCKLIST_RE.test(text)) return 'PG_VIOLATION'
  if (PROMPT_INJECTION_RE.test(text)) return 'PROMPT_INJECTION'
  return null
}

function makeEpisodeSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
  const suffix = randomUUID().slice(0, 6)
  return base ? `${base}-${suffix}` : `ep-${suffix}`
}

export function registerCreateRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: CreateRouteDeps,
): void {
  const store = deps.draftStore ?? new InMemoryEpisodeDraftStore()
  // shortcut: counted per API instance, move to Redis when the API runs more than one
  const draftLimiter = deps.draftLimiter ?? new SlidingWindowLimiter(10, 60 * 60_000)

  const ensureCreateEnabled = () => {
    if (deps.env.flags.createMode !== 'on') {
      throw new AppError(403, 'FORBIDDEN')
    }
  }

  app.post('/api/create/draft', async (c) => {
    ensureCreateEnabled()
    const userId = deps.getAuthUserId ? await deps.getAuthUserId(c.req.raw) : null
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    let raw: unknown
    try {
      raw = await c.req.json()
    } catch {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const parsed = DraftPromptRequest.safeParse(raw)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const violation = checkSafeText(parsed.data.idea)
    if (violation === 'PG_VIOLATION') return c.json({ error: 'PG_VIOLATION' }, 422)
    if (violation === 'PROMPT_INJECTION') throw new AppError(400, 'BAD_REQUEST')

    if (!draftLimiter.allow(userId)) throw new AppError(429, 'RATE_LIMITED')

    const draft = await writeEpisodeDraft({
      ...parsed.data,
      env: deps.env,
      fetchFn: deps.fetchFn,
      isSafe: (text) => checkSafeText(text) === null,
      onFailure: (reason) =>
        deps.logger?.warn({ requestId: c.get('requestId'), reason }, 'episode_draft_failed'),
    })
    if (!draft) throw new AppError(503, 'INTERNAL_ERROR')
    return c.json({ ...draft, validation: validateEpisodeReachability(draft.blocks) })
  })

  app.post('/api/create/validate', async (c) => {
    ensureCreateEnabled()
    let raw: unknown
    try {
      raw = await c.req.json()
    } catch {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const parsed = z
      .object({ blocks: z.array(StoryBlockNode).max(16) })
      .strict()
      .safeParse(raw)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const validation = validateEpisodeReachability(parsed.data.blocks)
    const layers = computeStoryBoardLayers(parsed.data.blocks).map((col) => col.map((n) => n.id))
    return c.json({ ...validation, layers })
  })

  app.post('/api/create/publish', async (c) => {
    ensureCreateEnabled()
    const userId = deps.getAuthUserId ? await deps.getAuthUserId(c.req.raw) : null
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')

    let raw: unknown
    try {
      raw = await c.req.json()
    } catch {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const parsed = EpisodePublishRequest.safeParse(raw)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')

    const combined = [
      parsed.data.title,
      parsed.data.tagline,
      parsed.data.situation,
      ...parsed.data.cast.map((m) => `${m.name} ${m.bio}`),
    ].join(' ')
    const violation = checkSafeText(combined)
    if (violation === 'PG_VIOLATION') return c.json({ error: 'PG_VIOLATION' }, 422)
    if (violation === 'PROMPT_INJECTION') throw new AppError(400, 'BAD_REQUEST')

    const validation = validateEpisodeReachability(parsed.data.blocks)
    if (!validation.valid) {
      return c.json({ error: 'INVALID_STORY_GRAPH', validation }, 422)
    }

    const id = parsed.data.id ?? makeEpisodeSlug(parsed.data.title)
    const record: PublishedEpisodeRecord = {
      ...parsed.data,
      id,
      ownerUserId: userId,
      status: 'published',
      shareUrl: `/episodes/${encodeURIComponent(id)}`,
      createdAt: new Date().toISOString(),
    }
    await store.savePublished(record)
    return c.json({ episode: record, validation }, 201)
  })

  app.get('/api/create/mine', async (c) => {
    ensureCreateEnabled()
    const userId = deps.getAuthUserId ? await deps.getAuthUserId(c.req.raw) : null
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    const episodes = await store.listByOwner(userId)
    return c.json({ episodes })
  })
}
