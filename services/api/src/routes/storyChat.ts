import { randomUUID } from 'node:crypto'
import { type ChatModels, type StoryChatEvent, StoryChatRequest } from '@ep/contracts'
import { loadSkills, loadStoryChatPrompt, loadStoryChatRules } from '@ep/scenarios'
import type { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { stream } from 'hono/streaming'
import type { Pool } from 'pg'
import type { ChatPurse } from '../adapters/chatPurse.ts'
import {
  type ConcurrencyLockStore,
  enforceLimit,
  InMemoryConcurrencyLockStore,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
} from '../adapters/distributedLimits.ts'
import { modelList, type PricedModel } from '../adapters/openRouterChat.ts'
import { withUserScope } from '../adapters/postgres.ts'
import type { WalletStore } from '../domain/billing.ts'
import type { Workshop } from '../domain/making.ts'
import { listOwnThings } from '../domain/ownPictures.ts'
import { shelfWith } from '../domain/pictureLibrary.ts'
import { chatAboutStory, type StoryChatResult } from '../domain/storyChat.ts'
import { type ApiEnv, chatKey } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import type { Logger } from '../lib/logger.ts'

const MAX_BODY_BYTES = 3_000_000
const HOUR_MS = 60 * 60_000
/** Proxies hang up on a connection that says nothing for a minute. */
const HEARTBEAT_MS = 15_000

export interface StoryChatRouteDeps {
  env: ApiEnv
  logger?: Pick<Logger, 'info' | 'warn'>
  fetchFn?: typeof fetch
  pool?: Pool | undefined
  purse?: ChatPurse | undefined
  walletStore?:
    | Pick<WalletStore, 'holdAiCoins' | 'settleAiCoins' | 'getOrInitWallet'>
    | (Pick<WalletStore, 'holdAiCoins' | 'settleAiCoins'> & {
        getOrInitWallet?: WalletStore['getOrInitWallet']
      })
    | undefined
  getAuthUserId?: ((req: Request) => Promise<string | null>) | undefined
  /** Distributed per-user lock so one account cannot run concurrent streams across instances. */
  concurrencyLocks?: ConcurrencyLockStore | undefined
  rateLimiter?: RateLimiterStore | undefined
  /** Nothing when nothing can be drawn or filmed here. */
  workshop?: Workshop | undefined
}

const priceOf = (model: PricedModel, tokens: { input: number; output: number }) =>
  tokens.input * model.input + tokens.output * model.output

export function registerStoryChatRoutes(
  app: Hono<{ Variables: { requestId: string } }>,
  deps: StoryChatRouteDeps,
): void {
  const { env, logger, fetchFn = fetch, pool, purse, walletStore, getAuthUserId } = deps
  const rules = loadStoryChatRules()
  const prompt = loadStoryChatPrompt()
  const skills = loadSkills()
  const models = modelList(fetchFn)
  const rateLimiter = deps.rateLimiter ?? new InMemoryRateLimiterStore()
  const locks = deps.concurrencyLocks ?? new InMemoryConcurrencyLockStore()
  const lockTtlMs = prompt.timeoutMs + 15_000
  const inCoins = (usd: number) => Math.ceil(usd / rules.usdPerCoin)
  const isOpen = env.flags.createMode === 'on' && chatKey(env) !== undefined

  async function record(
    user: string,
    model: string,
    recipe: string | undefined,
    ms: number,
    result: StoryChatResult,
  ) {
    const { usd, tokens, why } = result
    logger?.info({ model, recipe, outcome: why, usd, ...tokens, durationMs: ms }, 'story_chat')
    if (!pool) return
    await withUserScope(pool, user, (db) =>
      db.query(
        `INSERT INTO ai_usage(user_id,purpose,model,recipe,outcome,input_tokens,output_tokens,usd,duration_ms)
         VALUES($1,'story-chat',$2,$3,$4,$5,$6,$7,$8)`,
        [user, model, recipe ?? null, why, tokens.input, tokens.output, usd.toFixed(6), ms],
      ),
    ).catch((error: unknown) => logger?.warn({ err: error }, 'ai_usage_not_recorded'))
  }

  app.get('/api/create/chat/models', async (c) => {
    if (!isOpen) throw new AppError(503, 'INTERNAL_ERROR')
    const listed = await models().catch(() => {
      throw new AppError(503, 'INTERNAL_ERROR')
    })
    const reply: ChatModels = {
      defaultModel: rules.defaultModel,
      budget: rules.budgetCoins,
      models: listed.map((model) => ({
        id: model.id,
        name: model.name,
        canThink: model.canThink,
        isRecommended: rules.recommended.includes(model.id),
        editCoins: inCoins(priceOf(model, rules.typicalTokens.edit)),
        storyCoins: inCoins(priceOf(model, rules.typicalTokens.story)),
      })),
    }
    return c.json(reply)
  })

  const limitBody = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
      throw new AppError(413, 'BAD_REQUEST')
    },
  })
  app.post('/api/create/chat', limitBody, async (c) => {
    const user = await getAuthUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    const apiKey = chatKey(env)
    if (!isOpen || !apiKey || !purse || !walletStore) throw new AppError(503, 'INTERNAL_ERROR')
    const parsed = StoryChatRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const request = parsed.data
    const wanted = request.model ?? rules.defaultModel
    const model = (await models().catch(() => [])).find(({ id }) => id === wanted)
    if (!model) throw new AppError(request.model ? 400 : 503, 'BAD_REQUEST')
    await enforceLimit(rateLimiter, 'story-chat', user, rules.messagesPerHour, HOUR_MS)
    const lockToken = await locks.acquire('story-chat', user, lockTtlMs)
    if (!lockToken) throw new AppError(409, 'INVALID_PHASE')

    const { min, max, default: usual } = rules.budgetCoins
    const wish = Math.min(max, Math.max(min, request.budget ?? usual))
    c.header('Content-Type', 'application/x-ndjson; charset=utf-8')
    c.header('Cache-Control', 'no-store')
    c.header('X-Accel-Buffering', 'no')
    return stream(c, async (out) => {
      const left = new AbortController()
      out.onAbort(() => left.abort())
      const send = (event: StoryChatEvent) => void out.write(`${JSON.stringify(event)}\n`)
      const end = (why: Extract<StoryChatEvent, { kind: 'end' }>['why'], coins = 0) =>
        out.write(
          `${JSON.stringify({ kind: 'end', why, coins, model: model.name } satisfies StoryChatEvent)}\n`,
        )
      const heartbeat = setInterval(() => void out.write('\n'), HEARTBEAT_MS)
      const start = performance.now()
      const holdKey = `story-chat:${randomUUID()}`
      let held = 0
      let used = 0
      let activePurse = purse
      try {
        const snap = walletStore.getOrInitWallet ? await walletStore.getOrInitWallet(user) : null
        const tier =
          snap &&
          (snap.paidBalance > 0 ||
            snap.passActiveUntil !== null ||
            snap.creatorActiveUntil !== null)
            ? 'paid'
            : 'free'
        activePurse = purse.forTier ? purse.forTier(tier) : purse
        held = await walletStore.holdAiCoins(user, holdKey, wish)
        if (held === 0) return void (await end('no-coins'))
        const budgetUsd = held * rules.usdPerCoin
        if (!(await activePurse.hold(budgetUsd))) return void (await end('day-full'))
        const listOwn = async () =>
          pool
            ? withUserScope(pool, user, (db) => listOwnThings(db, user))
            : { pictures: [], clips: [] }
        const { workshop } = deps
        const { usdPerCoin } = rules
        const result = await chatAboutStory(request, {
          shelf: shelfWith(await listOwn()),
          making: workshop && { ...workshop, usdPerCoin, user, listOwn },
          apiKey,
          model,
          prompt,
          rules,
          skills,
          budgetUsd,
          fetchFn,
          send,
          signal: AbortSignal.any([left.signal, AbortSignal.timeout(prompt.timeoutMs)]),
          onFailure: (reason) =>
            logger?.warn(
              { requestId: c.get('requestId'), model: model.id, reason },
              'story_chat_failed',
            ),
        })
        const { usd, pictures } = result
        await activePurse.settle(budgetUsd, usd + pictures.costUsd)
        await record(user, model.id, request.recipe, Math.round(performance.now() - start), result)
        // An answer that broke is on us.
        used = result.why === 'failed' ? 0 : Math.min(held, inCoins(usd + pictures.priceUsd))
        const isBroke = result.why === 'budget' && held < wish
        await end(isBroke ? 'no-coins' : result.why, used)
      } finally {
        if (held > 0) await walletStore.settleAiCoins(user, holdKey, used)
        clearInterval(heartbeat)
        await locks.release('story-chat', user, lockToken)
      }
    })
  })
}
