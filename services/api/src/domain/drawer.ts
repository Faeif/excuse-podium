import { randomUUID } from 'node:crypto'
import { type DrawOrder, type PictureKind, type PlanLimits, readOwnAsset } from '@ep/contracts'
import { type DrawRules, loadDrawStyle } from '@ep/scenarios'
import type { Pool, PoolClient } from 'pg'
import type { FileStore } from '../adapters/fileStore.ts'
import { withUserScope } from '../adapters/postgres.ts'
import { type ApiEnv, chatKey } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import type { Logger } from '../lib/logger.ts'
import type { OrderOutcome } from '../routes/paidOrder.ts'
import { drawPicture, type Subject } from './drawing.ts'
import { gameArt } from './gameArt.ts'
import { listOwn, lookAt, type PictureData, type readPictureRow, uploadOf } from './ownPictures.ts'
import { readPicture } from './pictureFile.ts'
import { COUNT_PICTURES, findPicture, keepPicture } from './pictureKeeping.ts'
import { checkSafeText } from './textSafety.ts'

const SOURCE_WIDTH = 1024

export interface DrawJob {
  user: string
  key: string
  order: DrawOrder
  model: DrawRules['models'][number]
  subject: Subject
  limit: number
  /** Pictures that show how to draw it. */
  style: Uint8Array[]
}

export type DrawOutcome = OrderOutcome & { usd: number }

export interface Drawer {
  /** Everything that can be said before it costs anything. An order that was filled gives its picture. */
  prepare: (user: string, key: string, order: DrawOrder) => Promise<DrawJob | { id: string }>
  /** The picture is in the library when this ends well. */
  draw: (job: DrawJob) => Promise<DrawOutcome>
}

interface Deps {
  env: ApiEnv
  logger: Pick<Logger, 'info' | 'warn'>
  fetchFn: typeof fetch
  pool: Pool
  files: FileStore
  rules: DrawRules
  limitsOf: (user: string) => Promise<PlanLimits>
}

const newPicture = (user: string, key: string, id: string, order: DrawOrder) => {
  if (order.what === 'pose') return {}
  const { wish, model, refs } = order
  const data: PictureData = {
    artist: '',
    files: {},
    checked: [],
    isDrawn: true,
    isStyle: false,
    recipe: { wish, model, refs },
  }
  const first = (db: PoolClient) =>
    db.query(
      'INSERT INTO library_items(id,user_id,request_key,kind,name,data) VALUES($1,$2,$3,$4,$5,$6)',
      [id, user, key, order.kind, order.name, data],
    )
  return { first }
}

/** Draws for the library, whoever pays for it. Nothing when this server cannot draw. */
export function createDrawer({
  env,
  logger,
  fetchFn,
  pool,
  files,
  rules,
  limitsOf,
}: Deps): Drawer | null {
  const found = env.flags.createMode === 'on' ? chatKey(env) : undefined
  if (!found) return null
  const apiKey: string = found
  const gameStyle = loadDrawStyle(rules)
  const run =
    (user: string) =>
    <T>(act: (db: PoolClient) => Promise<T>) =>
      withUserScope(pool, user, act)

  async function bytesOf({ id, files: uploads }: ReturnType<typeof readPictureRow>) {
    const file = uploads.neutral && (await files.read(uploadOf(id, uploads.neutral, SOURCE_WIDTH)))
    return file ? new Uint8Array(await new Response(file).arrayBuffer()) : null
  }

  /** Their own way of drawing when they chose one, and that of the game for everybody else. */
  async function styleOf(user: string, kind: PictureKind, limit: number) {
    if (limit === 0) return gameStyle[kind]
    const chosen = (await run(user)((db) => listOwn(db, user))).filter(({ isStyle }) => isStyle)
    const alike = chosen.filter((own) => own.kind === kind)
    const shown = (alike.length > 0 ? alike : chosen).slice(0, limit)
    const own = (await Promise.all(shown.map(bytesOf))).filter((bytes) => bytes !== null)
    return own.length > 0 ? own : gameStyle[kind]
  }

  const isRefused = async (picture: Uint8Array) => {
    const onFailure = (reason: string) => logger.warn({ reason }, 'reference_not_looked_at')
    const verdict = await lookAt({ env, fetchFn, onFailure }, picture)
    if (!verdict) throw new AppError(503, 'INTERNAL_ERROR')
    return verdict.refuse !== null
  }

  async function referenceOf(user: string, asset: string) {
    const named = readOwnAsset(asset)
    if (!named) return gameArt(asset, SOURCE_WIDTH)
    const own = await run(user)((db) => findPicture(db, user, named.id))
    const bytes = await bytesOf(own)
    if (!bytes) throw new AppError(422, 'PICTURE_GONE')
    // Nobody looked at an upload yet, and a photo of somebody is not to be drawn from.
    const isKnown = own.isDrawn || own.checked.includes('neutral')
    if (!isKnown && (await isRefused(bytes))) throw new AppError(422, 'CONTENT_REFUSED')
    return bytes
  }

  async function subjectOf(user: string, order: DrawOrder): Promise<Subject> {
    if (order.what === 'new') {
      if (checkSafeText(`${order.name} ${order.wish}`)) throw new AppError(422, 'CONTENT_REFUSED')
      const refs = await Promise.all(order.refs.map((asset) => referenceOf(user, asset)))
      return { kind: order.kind, wish: order.wish, refs }
    }
    const own = await run(user)((db) => findPicture(db, user, order.of))
    // Somebody's own art is only shown to an AI that draws when they said so.
    if (own.kind === 'place' || !(own.isDrawn || own.isStyle)) throw new AppError(403, 'FORBIDDEN')
    if (own.files[order.pose] || !own.files.neutral) throw new AppError(409, 'BAD_REQUEST')
    const same = await bytesOf(own)
    if (!same) throw new AppError(422, 'PICTURE_GONE')
    return { kind: 'character', pose: order.pose, same }
  }

  async function prepare(user: string, key: string, order: DrawOrder) {
    const model = rules.models.find(({ id }) => id === order.model)
    if (!model) throw new AppError(400, 'BAD_REQUEST')
    const { prior, used } = await run(user)(async (db) => {
      const { rows } = await db.query(
        'SELECT id FROM library_items WHERE user_id=$1 AND request_key=$2',
        [user, key],
      )
      const { rows: count } = await db.query(COUNT_PICTURES, [user])
      return { prior: rows[0]?.id as string | undefined, used: count[0].used as number }
    })
    if (prior) return { id: prior }
    const subject = await subjectOf(user, order)
    const { pictures: limit, styles } = await limitsOf(user)
    if (used >= limit) throw new AppError(409, 'QUOTA_EXCEEDED')
    // Another expression keeps the style its character already has.
    const isOwnStyle = 'same' in subject && styles > 0
    const style = isOwnStyle ? [subject.same] : await styleOf(user, subject.kind, styles)
    return { user, key, order, model, subject, limit, style }
  }

  async function keep({ user, key, order, subject, limit }: DrawJob, bytes: Uint8Array | null) {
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

  async function draw(job: DrawJob): Promise<DrawOutcome> {
    const start = performance.now()
    let usd = 0
    let result: DrawOutcome['result']
    try {
      const drawing = await drawPicture(job.subject, job.model, {
        apiKey,
        rules,
        style: job.style,
        fetchFn,
      })
      usd = drawing.usd
      result = { id: await keep(job, drawing.bytes) }
    } catch (error) {
      result = { error: error instanceof AppError ? error.code : 'INTERNAL_ERROR' }
      logger.warn({ model: job.model.id, err: error }, 'drawing_failed')
    }
    const outcome = 'id' in result ? 'done' : result.error
    await record(job.user, job.model.id, outcome, usd, Math.round(performance.now() - start))
    return { usd, result }
  }

  return { prepare, draw }
}
