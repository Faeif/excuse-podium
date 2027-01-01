import {
  ChallengeReplyRequest,
  ChallengeView,
  CharacterInboxResponse,
  CharacterMemoryCreateRequest,
  type CharacterMemoryItem,
  CharacterMemoryListResponse,
  CharacterMessagesResponse,
  CharacterPersonaUpdateRequest,
  CharacterReplyRequest,
  CharacterStartRequest,
  ChatChannel,
  CreateChallengeRequest,
  Locale,
  Slug,
  startStory,
  TrophyShelfResponse,
  WeeklyPromptView,
} from '@ep/contracts'
import { loadSoloRules } from '@ep/scenarios'
import type { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { Pool } from 'pg'
import { z } from 'zod'
import enSolo from '../../../../packages/i18n/messages/en/solo.json' with { type: 'json' }
import thSolo from '../../../../packages/i18n/messages/th/solo.json' with { type: 'json' }
import type { UserDailyQuotaStore } from '../adapters/dailyQuotas.ts'
import {
  InMemoryRateLimiterStore,
  type RateLimiterStore,
  rateLimitHeaders,
} from '../adapters/distributedLimits.ts'
import {
  addCharacterMemory,
  appendCharacterExchange,
  applyAutoMemoryFact,
  buildTrophyShelf,
  deleteCharacterMemory,
  deleteCharacterThread,
  insertChallenge,
  insertChallengeReply,
  loadChallenge,
  loadChannelMessages,
  loadCharacterInbox,
  loadCharacterMemories,
  loadStoredMemoriesForRanking,
  loadWeeklyPromptView,
  maybeUpdateRollingSummary,
  type ReplyBeatInput,
  recordMemoryAccess,
  resolveStoryForExtras,
  startCharacterThread,
  updateCharacterPersona,
} from '../adapters/storyExtras.ts'
import type { StoryProgressStore } from '../adapters/storyProgress.ts'
import type { WebPushDispatcher } from '../adapters/webPush.ts'
import { consumeAiChatTurn, readAiChatQuota } from '../domain/aiQuota.ts'
import type { WalletStore } from '../domain/billing.ts'
import { type ClientIpOptions, extractClientIp } from '../domain/clientIp.ts'
import { formatMemoryPrefixLines, rankMemoriesForPrompt } from '../domain/memoryEngine.ts'
import {
  createDistributedIdempotencyStore,
  type DistributedIdempotencyStore,
} from '../domain/redisGuard.ts'
import { answerText } from '../domain/soloChat.ts'
import { askListener, questionAt } from '../domain/soloJudge.ts'
import { judgeExcuse } from '../domain/soloPlay.ts'
import {
  evaluateLorebookEntries,
  generateSoulChatReply,
  type SoulMetaTrailer,
} from '../domain/soulChatEngine.ts'
import { checkSafeText } from '../domain/textSafety.ts'
import type { Bulkhead } from '../lib/bulkhead.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import type { Logger } from '../lib/logger.ts'

const MAX_BODY_BYTES = 16 * 1024
const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS

const FALLBACK_COPY: Record<Locale, typeof thSolo.fallbacks> = {
  th: thSolo.fallbacks,
  en: enSolo.fallbacks,
}

function renderFallback(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '')
}

export interface StoryExtrasDeps {
  env: ApiEnv
  pool?: Pool | undefined
  progress?: StoryProgressStore | undefined
  getUserId?: ((req: Request) => Promise<string | null>) | undefined
  fetchFn?: typeof fetch | undefined
  logger?: Pick<Logger, 'warn'> | undefined
  ipOptions?: ClientIpOptions | undefined
  rateLimiter?: RateLimiterStore | undefined
  publicReadBulkhead?: Bulkhead | undefined
  push?: WebPushDispatcher | undefined
  walletStore?: WalletStore | undefined
  userQuotas?: UserDailyQuotaStore | undefined
  idempotencyStore?: DistributedIdempotencyStore | undefined
}

export function registerStoryExtrasRoutes(
  app: Hono<{ Variables: { requestId: string } }>,
  {
    env,
    pool,
    progress,
    getUserId,
    fetchFn,
    logger,
    ipOptions,
    rateLimiter: providedLimiter,
    publicReadBulkhead,
    push,
    walletStore,
    userQuotas,
    idempotencyStore: providedIdempotencyStore,
  }: StoryExtrasDeps,
): void {
  const idempotencyStore = providedIdempotencyStore ?? createDistributedIdempotencyStore()
  const rateLimiter = providedLimiter ?? new InMemoryRateLimiterStore()
  const runPublic = <T>(fn: () => Promise<T>) =>
    publicReadBulkhead ? publicReadBulkhead.run(fn) : fn()
  const limitBody = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
      throw new AppError(400, 'BAD_REQUEST')
    },
  })

  app.get('/api/trophies', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!progress) return c.json(TrophyShelfResponse.parse({ trophies: [], total: 0 }))
    const locale = Locale.catch('th').parse(c.req.query('locale'))
    return c.json(TrophyShelfResponse.parse(await buildTrophyShelf(pool, progress, user, locale)))
  })

  app.post('/api/challenges', limitBody, async (c) => {
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const user = await getUserId?.(c.req.raw)
    const actor = user ?? extractClientIp(c.req.raw, ipOptions)
    const verdict = await rateLimiter.consume('challenge-create', actor, 20, HOUR_MS)
    if (!verdict.allowed) {
      throw new AppError(429, 'RATE_LIMITED', undefined, rateLimitHeaders(verdict))
    }

    const parsed = CreateChallengeRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const data = parsed.data
    const unsafe = [
      data.storyTitle,
      data.prompt,
      data.listenerName,
      data.challengerName,
      data.challengerAnswer,
      data.challengerReply,
    ].some((text) => checkSafeText(text))
    if (unsafe) throw new AppError(422, 'CONTENT_REFUSED')

    const resolved = await resolveStoryForExtras(pool, data.storyId, data.locale, data.version)
    if (!resolved) throw new AppError(404, 'NOT_FOUND')
    const { story } = resolved
    const firstQuestion =
      (data.nodeId && story.nodes.find((n) => n.id === data.nodeId && questionAt(n)?.say)) ||
      story.nodes.find((n) => Boolean(questionAt(n)?.say)) ||
      story.nodes.find((n) => Boolean(questionAt(n)))
    const nodeId = firstQuestion?.id ?? story.start
    const listenerId =
      data.listenerId ?? questionAt(firstQuestion)?.say?.to ?? story.cast[0]?.id ?? 'listener'

    const challenge = await insertChallenge(pool, user ?? null, data, { nodeId, listenerId })
    return c.json({ id: challenge.id, challenge: ChallengeView.parse(challenge) }, 201)
  })

  app.get('/api/challenges/:id', async (c) => {
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const id = z.uuid().safeParse(c.req.param('id'))
    if (!id.success) throw new AppError(404, 'NOT_FOUND')
    const loaded = await runPublic(() => loadChallenge(pool, id.data))
    if (!loaded) throw new AppError(404, 'NOT_FOUND')
    return c.json(ChallengeView.parse(loaded.view))
  })

  app.post('/api/challenges/:id/answer', limitBody, async (c) => {
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const id = z.uuid().safeParse(c.req.param('id'))
    if (!id.success) throw new AppError(404, 'NOT_FOUND')
    const user = await getUserId?.(c.req.raw)
    const actor = user ?? extractClientIp(c.req.raw, ipOptions)
    const verdict = await rateLimiter.consume('challenge-answer', actor, 12, MINUTE_MS)
    if (!verdict.allowed) {
      throw new AppError(429, 'RATE_LIMITED', undefined, rateLimitHeaders(verdict))
    }

    const parsed = ChallengeReplyRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const { responderName, answer } = parsed.data
    if (checkSafeText(`${responderName}\n${answer}`)) throw new AppError(422, 'CONTENT_REFUSED')

    const loaded = await loadChallenge(pool, id.data)
    if (!loaded) throw new AppError(404, 'NOT_FOUND')
    const { view, nodeId } = loaded

    const resolved = await resolveStoryForExtras(pool, view.storyId, view.locale, view.version)
    const fallbackCopy = FALLBACK_COPY[view.locale] ?? FALLBACK_COPY.th
    let believed = false
    let replyText = renderFallback(fallbackCopy.challengeDoubt, { name: responderName })

    if (resolved) {
      const { story } = resolved
      const rules = loadSoloRules()
      const ruling = judgeExcuse(answer, story.words, [], rules)
      const mustDoubt = ruling.reason === 'banned-word'
      const aiNode = story.nodes.find((n) => n.id === nodeId && questionAt(n)?.say)
        ? nodeId
        : story.nodes.find((n) => Boolean(questionAt(n)?.say))?.id
      const reaction = aiNode
        ? await askListener(
            {
              story,
              locale: view.locale,
              nodeId: aiNode,
              excuse: answer,
              before: [],
              lastChance: true,
              mustDoubt,
              name: responderName,
            },
            {
              env,
              fetchFn,
              onFailure: (reason) =>
                logger?.warn({ requestId: c.get('requestId'), reason }, 'challenge_judge_failed'),
            },
          )
        : null
      if (reaction && !mustDoubt) {
        believed = reaction.sway >= 1 || (reaction.sway >= 0 && ruling.believed)
        replyText = reaction.line
      } else {
        believed = ruling.believed
        if (believed) {
          replyText = renderFallback(fallbackCopy.challengeBelieved, { name: responderName })
        } else if (mustDoubt && ruling.word) {
          replyText = renderFallback(fallbackCopy.challengeBusted, { word: ruling.word })
        }
      }
    }

    const saved = await insertChallengeReply(pool, id.data, user ?? null, {
      responderName,
      answer,
      reply: replyText.slice(0, 320),
      believed,
    })
    if (push && loaded.creatorId && loaded.creatorId !== user) {
      push.enqueue({
        userId: loaded.creatorId,
        category: 'challenge_reply',
        urgent: false,
        dedupeKey: `challenge-reply:${saved.id}`,
        topic: `ch_${id.data.replace(/-/g, '').slice(0, 24)}`,
        ttlSeconds: 86_400,
        tag: `challenge-${id.data}`,
        url: `/challenge/${id.data}`,
        event: { kind: 'challenge_reply', responderName: responderName.slice(0, 48) },
      })
    }
    const refreshed = await loadChallenge(pool, id.data)
    return c.json({ reply: saved, challenge: ChallengeView.parse(refreshed?.view ?? view) }, 201)
  })

  app.get('/api/inbox', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool || !progress) return c.json(CharacterInboxResponse.parse({ threads: [] }))
    const locale = Locale.catch('th').parse(c.req.query('locale'))
    const [inbox, quota] = await Promise.all([
      loadCharacterInbox(pool, progress, user, locale),
      readAiChatQuota({ userId: user, walletStore, userQuotas }),
    ])
    return c.json(CharacterInboxResponse.parse({ ...inbox, ...(quota ? { quota } : {}) }))
  })

  app.post('/api/inbox/:storyId/start', limitBody, async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool || !progress) throw new AppError(503, 'INTERNAL_ERROR')
    const verdict = await rateLimiter.consume('inbox-start', user, 20, MINUTE_MS)
    if (!verdict.allowed) {
      throw new AppError(429, 'RATE_LIMITED', undefined, rateLimitHeaders(verdict))
    }
    const slug = Slug.safeParse(c.req.param('storyId'))
    if (!slug.success) throw new AppError(404, 'NOT_FOUND')
    const parsed = CharacterStartRequest.safeParse(await c.req.json().catch(() => ({})))
    const locale = parsed.success ? parsed.data.locale : 'th'
    const resolved = await resolveStoryForExtras(pool, slug.data, locale)
    if (!resolved) throw new AppError(404, 'NOT_FOUND')
    const requestedChar = parsed.success ? parsed.data.characterId : undefined
    const char =
      resolved.story.cast.find((member) => member.id === requestedChar) ?? resolved.story.cast[0]
    if (!char) throw new AppError(404, 'NOT_FOUND')

    await startCharacterThread(pool, user, slug.data, char.id)
    const [refreshed, quota] = await Promise.all([
      loadCharacterInbox(pool, progress, user, locale),
      readAiChatQuota({ userId: user, walletStore, userQuotas }),
    ])
    const thread = refreshed.threads.find((t) => t.story === slug.data)
    if (!thread) throw new AppError(404, 'NOT_FOUND')
    return c.json({ thread, ...(quota ? { quota } : {}) }, 201)
  })

  app.delete('/api/inbox/:storyId', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const slug = Slug.safeParse(c.req.param('storyId'))
    if (!slug.success) throw new AppError(404, 'NOT_FOUND')
    const resetOnly = c.req.query('reset') === '1'
    const channelParam = ChatChannel.safeParse(c.req.query('channel')).data
    await deleteCharacterThread(pool, user, slug.data, { resetOnly, channel: channelParam })
    return c.json({ ok: true, story: slug.data, resetOnly })
  })

  app.get('/api/inbox/:storyId/messages', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const slug = Slug.safeParse(c.req.param('storyId'))
    if (!slug.success) throw new AppError(404, 'NOT_FOUND')
    const channel = ChatChannel.catch('dm').parse(c.req.query('channel'))
    const locale = Locale.catch('th').parse(c.req.query('locale'))
    const cursor = c.req.query('cursor') ?? null
    const limit = Number(c.req.query('limit') ?? '30') || 30
    const resolved = await resolveStoryForExtras(pool, slug.data, locale)
    const castNameOf = (id: string) => resolved?.story.cast.find((m) => m.id === id)?.name
    const page = await loadChannelMessages(
      pool,
      user,
      slug.data,
      channel,
      castNameOf,
      cursor,
      limit,
    )
    return c.json(
      CharacterMessagesResponse.parse({
        story: slug.data,
        channel,
        messages: page.messages,
        nextCursor: page.nextCursor,
      }),
    )
  })

  app.put('/api/inbox/:storyId/persona', limitBody, async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const slug = Slug.safeParse(c.req.param('storyId'))
    if (!slug.success) throw new AppError(404, 'NOT_FOUND')
    const parsed = CharacterPersonaUpdateRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    if (parsed.data.persona && checkSafeText(parsed.data.persona)) {
      throw new AppError(422, 'CONTENT_REFUSED')
    }
    const resolved = await resolveStoryForExtras(pool, slug.data, 'th')
    const leadId = resolved?.story.cast[0]?.id ?? 'lead'
    const saved = await updateCharacterPersona(pool, user, slug.data, leadId, parsed.data.persona)
    return c.json({ ok: true, story: slug.data, persona: saved })
  })

  app.get('/api/inbox/:storyId/memories', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) return c.json(CharacterMemoryListResponse.parse({ memories: [] }))
    const slug = Slug.safeParse(c.req.param('storyId'))
    if (!slug.success) throw new AppError(404, 'NOT_FOUND')
    const memories = await loadCharacterMemories(pool, user, slug.data)
    return c.json(CharacterMemoryListResponse.parse({ memories }))
  })

  app.post('/api/inbox/:storyId/memories', limitBody, async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const slug = Slug.safeParse(c.req.param('storyId'))
    if (!slug.success) throw new AppError(404, 'NOT_FOUND')
    const parsed = CharacterMemoryCreateRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    if (checkSafeText(parsed.data.content)) throw new AppError(422, 'CONTENT_REFUSED')
    const item = await addCharacterMemory(
      pool,
      user,
      slug.data,
      'lead',
      parsed.data.kind,
      parsed.data.content,
      {
        importance: parsed.data.importance,
        visibility: parsed.data.visibility,
      },
    )
    return c.json({ memory: item }, 201)
  })

  app.delete('/api/inbox/:storyId/memories/:memoryId', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const slug = Slug.safeParse(c.req.param('storyId'))
    const memId = z.uuid().safeParse(c.req.param('memoryId'))
    if (!slug.success || !memId.success) throw new AppError(404, 'NOT_FOUND')
    await deleteCharacterMemory(pool, user, slug.data, memId.data)
    return c.json({ ok: true })
  })

  app.post('/api/inbox/:storyId/reply', limitBody, async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool || !progress) throw new AppError(503, 'INTERNAL_ERROR')
    const rawIdemKey = c.req.header('x-idempotency-key')?.trim()
    const idemCacheKey =
      rawIdemKey && rawIdemKey.length >= 4 && rawIdemKey.length <= 100
        ? `${user}:${c.req.param('storyId')}:${rawIdemKey}`
        : null
    if (idemCacheKey) {
      const lock = await idempotencyStore.acquire<Record<string, unknown>>(idemCacheKey)
      if (lock.state === 'hit') return c.json(lock.payload)
      if (lock.state === 'pending') throw new AppError(409, 'BAD_REQUEST')
    }
    try {
      const verdict = await rateLimiter.consume('inbox-reply', user, 15, MINUTE_MS)
      if (!verdict.allowed) {
        throw new AppError(429, 'RATE_LIMITED', undefined, rateLimitHeaders(verdict))
      }

      const slug = Slug.safeParse(c.req.param('storyId'))
      if (!slug.success) throw new AppError(404, 'NOT_FOUND')
      const parsed = CharacterReplyRequest.safeParse(await c.req.json().catch(() => null))
      if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
      const {
        locale,
        text,
        playerName,
        channel = 'dm',
        pacing = 'normal',
        targetCharacterId,
        threadKind = 'episode_dm',
        action = 'send',
      } = parsed.data
      if (checkSafeText(`${playerName ?? ''}\n${text}`)) throw new AppError(422, 'CONTENT_REFUSED')

      const inbox = await loadCharacterInbox(pool, progress, user, locale)
      let thread = inbox.threads.find((t) => t.story === slug.data)
      if (!thread) {
        const resolvedInit = await resolveStoryForExtras(pool, slug.data, locale)
        const firstCast = resolvedInit?.story.cast[0]
        if (!resolvedInit || !firstCast) throw new AppError(404, 'NOT_FOUND')
        await startCharacterThread(pool, user, slug.data, firstCast.id)
        const refreshedInit = await loadCharacterInbox(pool, progress, user, locale)
        thread = refreshedInit.threads.find((t) => t.story === slug.data)
      }
      if (!thread) throw new AppError(404, 'NOT_FOUND')

      const billing = await consumeAiChatTurn({
        userId: user,
        requestId: c.get('requestId'),
        refId: slug.data,
        channel: 'inbox_ai',
        walletStore,
        userQuotas,
      })
      if (!billing.allowed) {
        throw new AppError(402, 'QUOTA_EXCEEDED')
      }

      const resolved = await resolveStoryForExtras(pool, slug.data, locale)
      const inboxCopy = FALLBACK_COPY[locale] ?? FALLBACK_COPY.th
      const activeCharId =
        (targetCharacterId && resolved?.story.cast.some((m) => m.id === targetCharacterId)
          ? targetCharacterId
          : thread.characterId) || thread.characterId
      let replyBeats: ReplyBeatInput[] = [
        {
          speakerId: activeCharId,
          speakerKind: 'character',
          body: renderFallback(inboxCopy.inboxReply, { title: thread.storyTitle }),
        },
      ]
      let replyMeta: SoulMetaTrailer = {}
      const newMemories: CharacterMemoryItem[] = []

      if (resolved) {
        const { story } = resolved
        const { bonds } = startStory(story)
        const endNode = story.nodes.find((n) => n.id === thread.endingId) ?? story.nodes[0]
        const allStoredMemories = await loadStoredMemoriesForRanking(pool, user, slug.data)
        const ranked = rankMemoriesForPrompt(allStoredMemories, {
          query: text,
          channel,
          activeCharacterId: activeCharId,
          allowGossipPrivate: channel === 'scene' && story.cast.length > 1,
        })
        // Fire-and-forget access reinforcement (never slows down reply).
        if (ranked.selectedIds.length > 0) {
          void recordMemoryAccess(pool, user, ranked.selectedIds)
        }

        const memoryPrefix = formatMemoryPrefixLines({
          playerPersona: thread.playerPersona,
          summary: thread.summary,
          pinned: ranked.pinned,
          ranked: ranked.ranked,
        })

        const channelHistory = channel === 'scene' ? (thread.sceneMessages ?? []) : thread.messages
        const modeDirective =
          channel === 'dm'
            ? {
                from: 'them' as const,
                text:
                  locale !== 'th'
                    ? '[Style: Private 1-on-1 DM] Reply naturally like a real chat text in 1-2 short bubbles. No stage directions or parentheses. Match the language the player writes in.'
                    : '[สไตล์: แชตส่วนตัว DM] ตอบสั้นกระชับเหมือนแชตคนจริง 1-2 บับเบิล ไม่ต้องใส่วงเล็บบรรยายฉาก และตอบด้วยภาษาที่ผู้เล่นพิมพ์มา',
              }
            : {
                from: 'them' as const,
                text:
                  pacing === 'add_tension'
                    ? locale !== 'th'
                      ? '[Style: Group Scene · DIRECTOR ADD TENSION] Escalate drama right now! First bubble: brief vivid "(scene action)" twist or interruption; second bubble: reactive in-character dialogue. Match player language.'
                      : '[สไตล์: ฉากกลุ่ม · ผู้กำกับเติมดราม่า] โยนจังหวะพลิกล็อกหรือคนแทรกเข้าฉากทันที! บับเบิลแรกใส่ (บรรยายเหตุการณ์/ท่าทางในวงเล็บ) บับเบิลถัดไปเป็นบทพูดอินกับฉาก'
                    : pacing === 'next_beat'
                      ? locale !== 'th'
                        ? '[Style: Group Scene · DIRECTOR NEXT BEAT] Move the scene forward to the next moment or location! First bubble: "(transition narration)"; second bubble: character dialogue reacting to the new moment.'
                        : '[สไตล์: ฉากกลุ่ม · ผู้กำกับขยับฉาก] พาเรื่องขยับไปจังหวะหรือเหตุการณ์ถัดไปทันที! บับเบิลแรกใส่ (บรรยายการเปลี่ยนจังหวะในวงเล็บ) บับเบิลถัดไปเป็นบทพูดตัวละคร'
                      : locale !== 'th'
                        ? '[Style: Group Scene Roleplay] Vivid roleplay with brief (action/expression) + in-character dialogue. Other cast members present may chime in naturally in bubble 2.'
                        : '[สไตล์: ฉากกลุ่มสวมบทบาท] ใส่ (บรรยายท่าทาง/สีหน้าสั้นๆ) คู่กับบทพูดธรรมชาติ ตัวละครอื่นในฉากสามารถแทรกแซวได้ในบับเบิลที่ 2',
              }

        const recent = [
          modeDirective,
          ...memoryPrefix,
          ...channelHistory.slice(-10).map((msg) => ({
            from: msg.sender === 'player' ? ('you' as const) : ('them' as const),
            text:
              msg.speakerName && msg.sender !== 'player'
                ? `${msg.speakerName}: ${msg.body.slice(0, 140)}`
                : msg.body.slice(0, 140),
          })),
        ]

        const activeMember = story.cast.find((m) => m.id === activeCharId) ?? story.cast[0]
        const soulCfg = 'soulConfig' in resolved ? resolved.soulConfig : undefined
        const storyPres = 'presentation' in resolved ? resolved.presentation : undefined
        const effectiveModelTier =
          parsed.data.modelTier ??
          (storyPres?.storyAiTier === 'fast'
            ? 'economy'
            : storyPres?.storyAiTier === 'deep'
              ? 'deep'
              : 'balanced')
        const activeLore =
          soulCfg?.lorebook && soulCfg.lorebook.length > 0
            ? evaluateLorebookEntries(
                soulCfg.lorebook,
                `${channelHistory
                  .slice(-6)
                  .map((m) => m.body)
                  .join('\n')}\n${text}`,
                { turn: channelHistory.length, stickyUntil: {}, cooldownUntil: {} },
              ).active
            : undefined
        const soulBioParts = [
          activeMember?.relation,
          activeMember?.want,
          activeMember?.secret,
          soulCfg?.description?.slice(0, 1800),
          soulCfg?.bio?.slice(0, 800),
          soulCfg?.missions && soulCfg.missions.length > 0
            ? `Hidden Relationship Missions: ${soulCfg.missions
                .slice(0, 5)
                .map((m) => `${m.title} (${m.aiCondition})`)
                .join('; ')}`
            : '',
        ].filter(Boolean)
        const soulReply =
          channel === 'dm' && env.OPENROUTER_API_KEY
            ? await generateSoulChatReply(
                {
                  locale,
                  threadKind,
                  modelTier: effectiveModelTier,
                  characterName: activeMember?.name ?? thread.characterName,
                  characterBio: soulBioParts.join(' · ') || thread.storyTitle,
                  storyTitle: thread.storyTitle,
                  playerName: playerName ?? (locale === 'th' ? 'คุณ' : 'You'),
                  playerPersona: thread.playerPersona,
                  memoryLines: memoryPrefix.map((m) => m.text),
                  reduceProtagonistSpeech: storyPres?.reduceProtagonistSpeech ?? true,
                  ...(activeLore && activeLore.length > 0 ? { loreEntries: activeLore } : {}),
                  ...(soulCfg?.oocDirectives && soulCfg.oocDirectives.length > 0
                    ? { oocDirectives: soulCfg.oocDirectives }
                    : {}),
                  history: channelHistory.map((msg) => ({
                    sender: msg.sender,
                    body: msg.body,
                  })),
                  playerText: text,
                  action,
                },
                { apiKey: env.OPENROUTER_API_KEY, fetchFn },
              )
            : null

        if (soulReply && soulReply.bubbles.length > 0) {
          replyMeta = soulReply.meta
          replyBeats = soulReply.bubbles.map((b) => ({
            speakerId: activeCharId,
            speakerKind: 'character' as const,
            body: b,
          }))
          if (soulReply.meta.memoryFact) {
            const savedAuto = await applyAutoMemoryFact(
              pool,
              user,
              slug.data,
              activeCharId,
              soulReply.meta.memoryFact,
              'private',
              allStoredMemories,
            ).catch(() => null)
            if (savedAuto) newMemories.push(savedAuto)
          }
        } else {
          const aiReply = await answerText(
            {
              story,
              locale,
              to: activeCharId,
              text,
              name: playerName,
              thread: recent,
              state: {
                nodeId: endNode?.id ?? story.start,
                bonds: { ...bonds },
                clues: [],
                flags: [],
                usedWords: [],
              },
            },
            {
              env,
              fetchFn,
              onFailure: (reason) =>
                logger?.warn({ requestId: c.get('requestId'), reason }, 'inbox_reply_failed'),
            },
          )

          if (aiReply.bubbles.length > 0) {
            if (channel === 'dm') {
              // Multi-bubble real messenger feel (up to 2 short bubbles, like Hiyam frame 018).
              replyBeats = aiReply.bubbles.slice(0, 2).map((b) => ({
                speakerId: activeCharId,
                speakerKind: 'character' as const,
                body: b,
              }))
            } else {
              // Multi-character + Director beats in 1 single LLM call!
              const otherCast = story.cast.filter((m) => m.id !== activeCharId)
              replyBeats = aiReply.bubbles.slice(0, 3).map((b, idx) => {
                const trimmed = b.trim()
                const looksDirector =
                  (pacing !== 'normal' && idx === 0) ||
                  (trimmed.startsWith('(') && trimmed.endsWith(')') && !trimmed.includes('"'))
                if (looksDirector) {
                  return { speakerId: 'director', speakerKind: 'director' as const, body: trimmed }
                }
                // If there is a 2nd/3rd character bubble in a multi-cast scene, let a co-star chime in cleanly.
                if (idx >= 1 && otherCast.length > 0) {
                  const mentioned = otherCast.find((m) => trimmed.startsWith(`${m.name}:`))
                  if (mentioned) {
                    return {
                      speakerId: mentioned.id,
                      speakerKind: 'character' as const,
                      body: trimmed.slice(mentioned.name.length + 1).trim(),
                    }
                  }
                  if (
                    idx === 2 ||
                    (idx === 1 && pacing === 'normal' && aiReply.bubbles.length >= 2)
                  ) {
                    const coStar = otherCast[(channelHistory.length + idx) % otherCast.length]
                    if (coStar) {
                      return {
                        speakerId: coStar.id,
                        speakerKind: 'character' as const,
                        body: trimmed,
                      }
                    }
                  }
                }
                return { speakerId: activeCharId, speakerKind: 'character' as const, body: trimmed }
              })
            }
          }

          // $0 extra-call Auto-Memory extraction with Mem0 dedup + supersede!
          if (aiReply.noted?.fact) {
            const savedAuto = await applyAutoMemoryFact(
              pool,
              user,
              slug.data,
              activeCharId,
              aiReply.noted.fact,
              channel === 'scene' ? 'shared' : 'private',
              allStoredMemories,
            ).catch(() => null)
            if (savedAuto) newMemories.push(savedAuto)
          }
        }
      }

      const newMessages = await appendCharacterExchange(
        pool,
        user,
        slug.data,
        activeCharId,
        text,
        replyBeats,
        channel,
      )

      // Non-blocking rolling narrative summary every 16 messages.
      const nextChannelMessages = [
        ...(channel === 'scene' ? (thread.sceneMessages ?? []) : thread.messages),
        ...newMessages,
      ]
      void maybeUpdateRollingSummary(
        pool,
        user,
        slug.data,
        activeCharId,
        thread.summary,
        nextChannelMessages.map((m) => ({
          sender: m.sender === 'player' ? 'player' : (m.speakerName ?? thread.characterName),
          body: m.body,
        })),
      )

      const [refreshed, quota] = await Promise.all([
        loadCharacterInbox(pool, progress, user, locale),
        readAiChatQuota({ userId: user, walletStore, userQuotas }),
      ])
      const updated = refreshed.threads.find((t) => t.story === slug.data) ?? thread
      const enrichedNewMessages = newMessages.map((m, idx) =>
        m.sender === 'character' && idx === newMessages.length - 1
          ? {
              ...m,
              ...(replyMeta.mood ? { mood: replyMeta.mood } : {}),
              ...(replyMeta.heart !== undefined ? { heartDelta: replyMeta.heart } : {}),
              ...(replyMeta.trust !== undefined ? { trustDelta: replyMeta.trust } : {}),
              ...(replyMeta.choices?.length ? { starterChoices: replyMeta.choices } : {}),
            }
          : m,
      )
      const responsePayload = {
        thread: updated,
        newMessages: enrichedNewMessages,
        newMemories,
        meta: replyMeta,
        billing: {
          usedFreeSlot: billing.usedFreeSlot,
          coinsSpent: billing.coinsSpent,
          freeRemaining: billing.freeRemaining,
          balance: billing.balance,
          unlimited: billing.unlimited,
        },
        ...(quota ? { quota } : {}),
      }
      if (idemCacheKey) {
        await idempotencyStore.complete(idemCacheKey, responsePayload, 120)
      }
      return c.json(responsePayload)
    } catch (err) {
      if (idemCacheKey) {
        await idempotencyStore.release(idemCacheKey)
      }
      throw err
    }
  })

  app.get('/api/weekly-prompt', async (c) => {
    const locale = Locale.catch('th').parse(c.req.query('locale'))
    return c.json(WeeklyPromptView.parse(await runPublic(() => loadWeeklyPromptView(pool, locale))))
  })
}
