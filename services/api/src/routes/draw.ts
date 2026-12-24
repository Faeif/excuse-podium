import { randomUUID } from 'node:crypto'
import { type DrawModels, DrawOrder, type DrawResult, type PlanLimits } from '@ep/contracts'
import { type DrawRules, loadDrawRules, loadDrawStyle, loadStoryChatRules } from '@ep/scenarios'
import type { Context, Hono } from 'hono'
import { stream } from 'hono/streaming'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import type { ChatPurse } from '../adapters/chatPurse.ts'
import type { FileStore } from '../adapters/fileStore.ts'
import { withUserScope } from '../adapters/postgres.ts'
import type { WalletStore } from '../domain/billing.ts'
import { drawPicture, type Subject } from '../domain/drawing.ts'
import { lookAt, type PictureData, uploadOf } from '../domain/ownPictures.ts'
import { readPicture } from '../domain/pictureFile.ts'
import { COUNT_PICTURES, findPicture, keepPicture } from '../domain/pictureKeeping.ts'
import { checkSafeText } from '../domain/textSafety.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import { type ApiEnv, chatKey } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import type { Logger } from '../lib/logger.ts'

const HOUR_MS = 60 * 60_000
/** Proxies hang up on a connection that says nothing for a minute, and JSON may start with spaces. */
const HEARTBEAT_MS = 15_000
const SOURCE_WIDTH = 1024

interface Deps {
  env: ApiEnv
  logger: Pick<Logger, 'info' | 'warn'>
  fetchFn?: typeof fetch | undefined
  pool: Pool | undefined
  files: FileStore | undefined
  purse: ChatPurse | undefined
  walletStore: Pick<WalletStore, 'holdAiCoins' | 'settleAiCoins'> | undefined
  getAuthUserId: ((req: Request) => Promise<string | null>) | undefined
  limitsOf: (user: string) => Promise<PlanLimits>
}

interface Job {
  user: string
  key: string
  order: DrawOrder
  model: DrawRules['models'][number]
  subject: Subject
  limit: number
}

const newPicture = (user: string, key: string, id: string, order: DrawOrder) => {
  if (order.what === 'pose') return {}
  const data: PictureData = { artist: '', files: {}, checked: [], isDrawn: true }
  const first = (db: PoolClient) =>
    db.query(
      'INSERT INTO library_items(id,user_id,request_key,kind,name,data) VALUES($1,$2,$3,$4,$5,$6)',
      [id, user, key, order.kind, order.name, data],
    )
  return { first }
}

export function registerDrawRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: Deps,
): void {
  const { env, logger, fetchFn = fetch, pool, files, purse, walletStore } = deps
  const rules = loadDrawRules()
  const style = loadDrawStyle(rules)
  const { usdPerCoin } = loadStoryChatRules()
  const limiter = new SlidingWindowLimiter(rules.perHour, HOUR_MS)
  const busy = new Set<string>()
  const apiKey = env.flags.createMode === 'on' ? chatKey(env) : undefined
  const isOpen = Boolean(apiKey && pool && files && purse && walletStore)
  const run =
    (user: string) =>
    <T>(act: (db: PoolClient) => Promise<T>) => {
      if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
      return withUserScope(pool, user, act)
    }

  async function subjectOf(user: string, order: DrawOrder): Promise<Subject> {
    if (order.what === 'new') {
      if (checkSafeText(`${order.name} ${order.wish}`)) throw new AppError(422, 'CONTENT_REFUSED')
      return { kind: order.kind, wish: order.wish }
    }
    const own = await run(user)((db) => findPicture(db, user, order.of))
    // Somebody's own art is never shown to an AI that draws.
    if (own.kind === 'place' || !own.isDrawn) throw new AppError(403, 'FORBIDDEN')
    if (own.files[order.pose] || !own.files.neutral) throw new AppError(409, 'BAD_REQUEST')
    const file = await files?.read(uploadOf(order.of, own.files.neutral, SOURCE_WIDTH))
    if (!file) throw new AppError(422, 'PICTURE_GONE')
    const same = new Uint8Array(await new Response(file).arrayBuffer())
    return { kind: 'character', pose: order.pose, same }
  }

  async function readJob(c: Context, user: string): Promise<Job | { id: string }> {
    const key = z.uuid().safeParse(c.req.header('X-Idempotency-Key'))
    const parsed = DrawOrder.safeParse(await c.req.json().catch(() => null))
    const order = parsed.data
    const model = rules.models.find(({ id }) => id === order?.model)
    if (!key.success || !order || !model) throw new AppError(400, 'BAD_REQUEST')
    const { prior, used } = await run(user)(async (db) => {
      const { rows } = await db.query(
        'SELECT id FROM library_items WHERE user_id=$1 AND request_key=$2',
        [user, key.data],
      )
      const { rows: count } = await db.query(COUNT_PICTURES, [user])
      return { prior: rows[0]?.id as string | undefined, used: count[0].used as number }
    })
    if (prior) return { id: prior }
    const subject = await subjectOf(user, order)
    const { pictures: limit } = await deps.limitsOf(user)
    if (used >= limit) throw new AppError(409, 'QUOTA_EXCEEDED')
    return { user, key: key.data, order, model, subject, limit }
  }

  /** The picture is in the library when this ends well. Otherwise nothing is paid. */
  async function draw(
    { user, key, order, model, subject, limit }: Job,
    spent: (usd: number) => void,
  ) {
    if (!apiKey || !files) throw new AppError(503, 'INTERNAL_ERROR')
    const { bytes, usd } = await drawPicture(subject, model, { apiKey, rules, style, fetchFn })
    spent(usd)
    const drawn = bytes && (await readPicture(bytes, subject.kind))
    const small = drawn?.values().next().value
    if (!drawn || !small) throw new AppError(502, 'INTERNAL_ERROR')
    const onFailure = (reason: string) => logger.warn({ reason }, 'drawing_not_looked_at')
    // Nobody else sees it yet, so without an answer the look at publishing is enough.
    const verdict = await lookAt({ env, fetchFn, onFailure }, small)
    if (verdict?.refuse) throw new AppError(422, 'CONTENT_REFUSED')
    const id = order.what === 'pose' ? order.of : randomUUID()
    const pose = order.what === 'pose' ? order.pose : 'neutral'
    const first = newPicture(user, key, id, order)
    await keepPicture({ files, run: run(user) }, user, { id, pose, drawn, limit, ...first })
    return id
  }

  const record = (user: string, model: string, outcome: string, usd: number, ms: number) => {
    logger.info({ model, outcome, usd, durationMs: ms }, 'picture_drawn')
    return run(user)((db) =>
      db.query(
        `INSERT INTO ai_usage(user_id,purpose,model,outcome,input_tokens,output_tokens,usd,duration_ms)
         VALUES($1,'picture',$2,$3,0,0,$4,$5)`,
        [user, model, outcome, usd.toFixed(6), ms],
      ),
    ).catch((error: unknown) => logger.warn({ err: error }, 'ai_usage_not_recorded'))
  }

  /** Sets the coins aside, or says why the picture cannot be paid. */
  async function hold(user: string, holdKey: string, coins: number) {
    if (!purse || !walletStore) throw new AppError(503, 'INTERNAL_ERROR')
    const held = await walletStore.holdAiCoins(user, holdKey, coins)
    const isPaid = held === coins
    if (isPaid && (await purse.hold(coins * usdPerCoin))) return { purse, walletStore }
    if (held > 0) await walletStore.settleAiCoins(user, holdKey, 0, 'picture')
    throw isPaid ? new AppError(503, 'QUOTA_EXCEEDED') : new AppError(402, 'QUOTA_EXCEEDED')
  }

  async function paidDrawing(job: Job, paid: Awaited<ReturnType<typeof hold>>, holdKey: string) {
    const { user, model, subject } = job
    const coins = model.coins[subject.kind]
    const start = performance.now()
    let usd = 0
    let result: DrawResult
    try {
      result = { id: await draw(job, (cost) => (usd = cost)) }
    } catch (error) {
      result = { error: error instanceof AppError ? error.code : 'INTERNAL_ERROR' }
      logger.warn({ model: model.id, err: error }, 'drawing_failed')
    }
    const isDone = 'id' in result
    await paid.walletStore.settleAiCoins(user, holdKey, isDone ? coins : 0, 'picture')
    await paid.purse.settle(coins * usdPerCoin, usd)
    const outcome = 'id' in result ? 'done' : result.error
    await record(user, model.id, outcome, usd, Math.round(performance.now() - start))
    return result
  }

  app.get('/api/library/draw', (c) => {
    if (!isOpen) throw new AppError(503, 'INTERNAL_ERROR')
    const models: DrawModels = rules.models.map(({ id, name, coins }) => ({ id, name, coins }))
    return c.json(models)
  })

  app.post('/api/library/draw', async (c) => {
    const user = await deps.getAuthUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!isOpen) throw new AppError(503, 'INTERNAL_ERROR')
    if (busy.has(user)) throw new AppError(409, 'INVALID_PHASE')
    if (!limiter.allow(user)) throw new AppError(429, 'RATE_LIMITED')
    busy.add(user)
    const holdKey = `picture:${randomUUID()}`
    try {
      const job = await readJob(c, user)
      if ('id' in job) {
        busy.delete(user)
        return c.json(job)
      }
      const paid = await hold(user, holdKey, job.model.coins[job.subject.kind])
      c.header('Content-Type', 'application/json; charset=utf-8')
      c.header('X-Accel-Buffering', 'no')
      return stream(c, async (out) => {
        const heartbeat = setInterval(() => void out.write(' '), HEARTBEAT_MS)
        // Goes on when somebody leaves the page: the picture is then in their library.
        const result = await paidDrawing(job, paid, holdKey).finally(() => {
          clearInterval(heartbeat)
          busy.delete(user)
        })
        await out.write(JSON.stringify(result))
      })
    } catch (error) {
      busy.delete(user)
      throw error
    }
  })
}
