import { randomUUID } from 'node:crypto'
import {
  computeStoryBoardLayers,
  Locale,
  Slug,
  StoryBlockNode,
  validateEpisodeReachability,
} from '@ep/contracts'
import type { Hono } from 'hono'
import { z } from 'zod'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'

const PG_BLOCKLIST_RE =
  /(?:porn|nsfw|nude|gore|suicide|self[- ]?harm|kill\s+yourself|ฆ่าตัวตาย|ลามก|โป๊(?!ะ)|เปลือย)/i
const PROMPT_INJECTION_RE =
  /(?:ignore\s+(?:all\s+)?(?:previous|prior)\s+instructions|system\s*prompt|you\s+are\s+now\s+|developer\s+mode|jailbreak)/i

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

const DraftPromptRequest = z
  .object({
    idea: z.string().trim().min(4).max(300),
    locale: Locale.default('th'),
  })
  .strict()

const DraftCastSchema = z
  .object({
    id: Slug,
    name: z.string().trim().min(1).max(40),
    role: z.enum(['lead', 'bubble']),
    bio: z.string().trim().min(4).max(160),
    portraitAssetId: z.enum(ALLOWED_CREATE_PORTRAITS),
  })
  .strict()

export const EpisodePublishRequest = z
  .object({
    id: Slug.optional(),
    title: z.string().trim().min(2).max(80),
    tagline: z.string().trim().min(4).max(140),
    situation: z.string().trim().min(8).max(240),
    locale: Locale.default('th'),
    backdropAssetId: z.enum(ALLOWED_CREATE_BACKDROPS),
    cast: z.array(DraftCastSchema).length(3),
    blocks: z.array(StoryBlockNode).min(2).max(16),
    blockTitles: z.record(Slug, z.string().trim().min(1).max(80)).default({}),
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

  const ensureCreateEnabled = () => {
    if (deps.env.flags.createMode !== 'on') {
      throw new AppError(403, 'FORBIDDEN')
    }
  }

  app.post('/api/create/draft', async (c) => {
    ensureCreateEnabled()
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

    const { idea, locale } = parsed.data
    const snippet = idea.slice(0, 56)
    const isEn = locale === 'en'

    const blocks: StoryBlockNode[] = [
      { id: 'intro', kind: 'narrator', nextBlockIds: ['scene-1'] },
      { id: 'scene-1', kind: 'scene', nextBlockIds: ['branch-1'], inputMode: 'simultaneous_clip' },
      { id: 'branch-1', kind: 'branch', nextBlockIds: ['ending-saved', 'ending-busted'] },
      { id: 'ending-saved', kind: 'ending', nextBlockIds: [] },
      { id: 'ending-busted', kind: 'ending', nextBlockIds: [] },
    ]
    const validation = validateEpisodeReachability(blocks)

    return c.json({
      title: isEn ? `Alibi Showdown: ${snippet}` : `ศึกแก้ตัว: ${snippet}`,
      tagline: isEn
        ? 'Talk your way out before the whole cast spots the loophole!'
        : 'เอาตัวรอดให้ได้ก่อนตัวละครทั้งฉากจะจับโป๊ะพร้อมกัน!',
      situation: isEn
        ? `Caught red-handed in: ${snippet}. Deliver your best 15-second alibi!`
        : `โดนจับได้คาหนังคาเขาเรื่อง: ${snippet} รีบแก้ตัวให้รอดใน 15 วิ!`,
      locale,
      backdropAssetId: ALLOWED_CREATE_BACKDROPS[0],
      cast: isEn
        ? [
            {
              id: 'lead-inspector',
              name: 'Inspector Sharp',
              role: 'lead',
              bio: 'Eagle-eyed host who checks every single timestamp.',
              portraitAssetId: 'avatar.m4-biz',
            },
            {
              id: 'hype-friend',
              name: 'Max Hype',
              role: 'bubble',
              bio: 'Loud sidekick who amplifies every dramatic twist.',
              portraitAssetId: 'avatar.f4-chaotic',
            },
            {
              id: 'witness-cat',
              name: 'Mochi the Witness',
              role: 'bubble',
              bio: 'Deadpan witness who saw everything from the shelf.',
              portraitAssetId: 'avatar.x1-cat',
            },
          ]
        : [
            {
              id: 'lead-inspector',
              name: 'พี่เป๊ะจับผิด',
              role: 'lead',
              bio: 'สายละเอียด จับไทม์ไลน์แม่นทุกนาที ไม่เชื่อคำอ้างง่ายๆ',
              portraitAssetId: 'avatar.m4-biz',
            },
            {
              id: 'hype-friend',
              name: 'บีมสายปั่น',
              role: 'bubble',
              bio: 'เพื่อนขี้แกล้งที่พร้อมขยายดราม่าทุกประโยคให้ฮาทั้งห้อง',
              portraitAssetId: 'avatar.f4-chaotic',
            },
            {
              id: 'witness-cat',
              name: 'เจ้าส้มพยานลับ',
              role: 'bubble',
              bio: 'พยานเงียบที่นั่งดูอยู่ตลอดและพร้อมแฉแบบหน้าตาย',
              portraitAssetId: 'avatar.x1-cat',
            },
          ],
      blocks,
      blockTitles: isEn
        ? {
            intro: 'Opening Hook',
            'scene-1': 'Main Excuse Round',
            'branch-1': 'Verdict Split',
            'ending-saved': 'Smooth Escape',
            'ending-busted': 'Caught Red-Handed',
          }
        : {
            intro: 'เกริ่นเปิดฉาก',
            'scene-1': 'ด่านแก้ตัวหลัก',
            'branch-1': 'ทางแยกคำตัดสิน',
            'ending-saved': 'รอดตัวแบบเนียนกริบ',
            'ending-busted': 'โป๊ะแตกคาโพเดียม',
          },
      validation,
    })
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
