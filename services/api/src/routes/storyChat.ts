import { type ChatModels, type StoryChatEvent, StoryChatRequest } from '@ep/contracts'
import { loadSkills, loadStoryChatPrompt, loadStoryChatRules } from '@ep/scenarios'
import type { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { stream } from 'hono/streaming'
import type { Pool } from 'pg'
import type { ChatPurse } from '../adapters/chatPurse.ts'
import { modelList, type PricedModel } from '../adapters/openRouterChat.ts'
import { withUserScope } from '../adapters/postgres.ts'
import { chatAboutStory, type StoryChatResult } from '../domain/storyChat.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import type { Logger } from '../lib/logger.ts'

const MAX_BODY_BYTES = 1_000_000
const HOUR_MS = 60 * 60_000
/** Proxies hang up on a connection that says nothing for a minute. */
const HEARTBEAT_MS = 15_000

export interface StoryChatRouteDeps {
  env: ApiEnv
  logger?: Pick<Logger, 'info' | 'warn'>
  fetchFn?: typeof fetch
  pool?: Pool | undefined
  purse?: ChatPurse | undefined
  getAuthUserId?: ((req: Request) => Promise<string | null>) | undefined
}

const chatKey = ({ LLM_MODE, OPENROUTER_CHAT_API_KEY, OPENROUTER_API_KEY }: ApiEnv) =>
  LLM_MODE === 'openrouter' || LLM_MODE === 'auto'
    ? OPENROUTER_CHAT_API_KEY || OPENROUTER_API_KEY
    : undefined

const priceOf = (model: PricedModel, tokens: { input: number; output: number }) =>
  tokens.input * model.input + tokens.output * model.output

export function registerStoryChatRoutes(
  app: Hono<{ Variables: { requestId: string } }>,
  { env, logger, fetchFn = fetch, pool, purse, getAuthUserId }: StoryChatRouteDeps,
): void {
  const rules = loadStoryChatRules()
  const prompt = loadStoryChatPrompt()
  const skills = loadSkills()
  const models = modelList(fetchFn)
  const limiter = new SlidingWindowLimiter(rules.messagesPerHour, HOUR_MS)
  const busy = new Set<string>()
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
    if (!isOpen || !apiKey || !purse) throw new AppError(503, 'INTERNAL_ERROR')
    const parsed = StoryChatRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const request = parsed.data
    const wanted = request.model ?? rules.defaultModel
    const model = (await models().catch(() => [])).find(({ id }) => id === wanted)
    if (!model) throw new AppError(request.model ? 400 : 503, 'BAD_REQUEST')
    if (busy.has(user)) throw new AppError(409, 'INVALID_PHASE')
    if (!limiter.allow(user)) throw new AppError(429, 'RATE_LIMITED')

    const { min, max, default: usual } = rules.budgetCoins
    const budgetUsd = Math.min(max, Math.max(min, request.budget ?? usual)) * rules.usdPerCoin
    busy.add(user)
    c.header('Content-Type', 'application/x-ndjson; charset=utf-8')
    c.header('Cache-Control', 'no-store')
    c.header('X-Accel-Buffering', 'no')
    return stream(c, async (out) => {
      const left = new AbortController()
      out.onAbort(() => left.abort())
      const send = (event: StoryChatEvent) => void out.write(`${JSON.stringify(event)}\n`)
      const end = (why: StoryChatResult['why'], usd: number) =>
        out.write(
          `${JSON.stringify({ kind: 'end', why, coins: usd > 0 ? inCoins(usd) : 0, model: model.name } satisfies StoryChatEvent)}\n`,
        )
      const heartbeat = setInterval(() => void out.write('\n'), HEARTBEAT_MS)
      const start = performance.now()
      try {
        if (!(await purse.hold(budgetUsd))) return void (await end('day-full', 0))
        const result = await chatAboutStory(request, {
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
        await purse.settle(budgetUsd, result.usd)
        await record(user, model.id, request.recipe, Math.round(performance.now() - start), result)
        await end(result.why, result.usd)
      } finally {
        clearInterval(heartbeat)
        busy.delete(user)
      }
    })
  })
}
