import {
  ChallengeReplyRequest,
  ChallengeView,
  CharacterInboxResponse,
  CharacterMemoryCreateRequest,
  CharacterMemoryListResponse,
  CharacterReplyRequest,
  CharacterStartRequest,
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
  buildTrophyShelf,
  deleteCharacterMemory,
  deleteCharacterThread,
  insertChallenge,
  insertChallengeReply,
  loadChallenge,
  loadCharacterInbox,
  loadCharacterMemories,
  loadWeeklyPromptView,
  resolveStoryForExtras,
  startCharacterThread,
} from '../adapters/storyExtras.ts'
import type { StoryProgressStore } from '../adapters/storyProgress.ts'
import type { WebPushDispatcher } from '../adapters/webPush.ts'
import { consumeAiChatTurn, readAiChatQuota } from '../domain/aiQuota.ts'
import type { WalletStore } from '../domain/billing.ts'
import { type ClientIpOptions, extractClientIp } from '../domain/clientIp.ts'
import { answerText } from '../domain/soloChat.ts'
import { askListener, questionAt } from '../domain/soloJudge.ts'
import { judgeExcuse } from '../domain/soloPlay.ts'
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
  }: StoryExtrasDeps,
): void {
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
    await deleteCharacterThread(pool, user, slug.data, { resetOnly })
    return c.json({ ok: true, story: slug.data, resetOnly })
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
    const verdict = await rateLimiter.consume('inbox-reply', user, 15, MINUTE_MS)
    if (!verdict.allowed) {
      throw new AppError(429, 'RATE_LIMITED', undefined, rateLimitHeaders(verdict))
    }

    const slug = Slug.safeParse(c.req.param('storyId'))
    if (!slug.success) throw new AppError(404, 'NOT_FOUND')
    const parsed = CharacterReplyRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const { locale, text, playerName } = parsed.data
    if (checkSafeText(`${playerName ?? ''}\n${text}`)) throw new AppError(422, 'CONTENT_REFUSED')

    const inbox = await loadCharacterInbox(pool, progress, user, locale)
    const thread = inbox.threads.find((t) => t.story === slug.data)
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
    let replyBody = renderFallback(inboxCopy.inboxReply, { title: thread.storyTitle })

    if (resolved) {
      const { story } = resolved
      const { bonds } = startStory(story)
      const endNode = story.nodes.find((n) => n.id === thread.endingId) ?? story.nodes[0]
      const savedMemories = await loadCharacterMemories(pool, user, slug.data)
      const memoryPrefix = savedMemories
        .slice(0, 4)
        .map((m) => ({ from: 'them' as const, text: `[Memory] ${m.content.slice(0, 120)}` }))
      const recent = [
        ...memoryPrefix,
        ...thread.messages.slice(-8).map((msg) => ({
          from: msg.sender === 'player' ? ('you' as const) : ('them' as const),
          text: msg.body.slice(0, 140),
        })),
      ]
      const aiReply = await answerText(
        {
          story,
          locale,
          to: thread.characterId,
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
        replyBody = aiReply.bubbles.join(' ')
      }
    }

    await appendCharacterExchange(pool, user, slug.data, thread.characterId, text, replyBody)
    const [refreshed, quota] = await Promise.all([
      loadCharacterInbox(pool, progress, user, locale),
      readAiChatQuota({ userId: user, walletStore, userQuotas }),
    ])
    const updated = refreshed.threads.find((t) => t.story === slug.data) ?? thread
    return c.json({
      thread: updated,
      billing: {
        usedFreeSlot: billing.usedFreeSlot,
        coinsSpent: billing.coinsSpent,
        freeRemaining: billing.freeRemaining,
        balance: billing.balance,
        unlimited: billing.unlimited,
      },
      ...(quota ? { quota } : {}),
    })
  })

  app.get('/api/weekly-prompt', async (c) => {
    const locale = Locale.catch('th').parse(c.req.query('locale'))
    return c.json(WeeklyPromptView.parse(await runPublic(() => loadWeeklyPromptView(pool, locale))))
  })
}
