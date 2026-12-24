import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { type ClipOrder, type PlanLimits, readOwnAsset } from '@ep/contracts'
import type { ClipRules } from '@ep/scenarios'
import type { Pool, PoolClient } from 'pg'
import manifest from '../../../../packages/assets/manifest.json' with { type: 'json' }
import type { FileStore } from '../adapters/fileStore.ts'
import { withUserScope } from '../adapters/postgres.ts'
import { type ApiEnv, chatKey } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import type { Logger } from '../lib/logger.ts'
import type { OrderOutcome } from '../routes/paidOrder.ts'
import { filmClip } from './filming.ts'
import { type ClipData, filmOf, removeFilm, watchClip } from './ownClips.ts'
import { uploadOf } from './ownPictures.ts'
import { asFirstFrame } from './pictureFile.ts'
import { COUNT_PICTURES, findPicture } from './pictureKeeping.ts'
import { checkSafeText } from './textSafety.ts'

const FRAME_WIDTH = 1536
const PLACE = /^backdrop\./
/** The service has rules of its own about what it films. */
const AGAINST_ITS_RULES = /content policy|moderat/i

interface FilmJob {
  user: string
  key: string
  order: ClipOrder
  model: ClipRules['models'][number]
  picture: Uint8Array
  limit: number
}

export interface Filmer {
  /** Everything that can be said before it costs anything. An order that was filled gives its clip. */
  prepare: (user: string, key: string, order: ClipOrder) => Promise<FilmJob | { id: string }>
  /** The clip is in the library when this ends well. */
  film: (job: FilmJob) => Promise<OrderOutcome>
}

interface Deps {
  env: ApiEnv
  logger: Pick<Logger, 'info' | 'warn'>
  fetchFn: typeof fetch
  pool: Pool
  files: FileStore
  rules: ClipRules
  limitsOf: (user: string) => Promise<PlanLimits>
}

/** A place of the game, the way the web app shows it. */
async function gamePlace(asset: string) {
  const entry = PLACE.test(asset)
    ? (manifest as Record<string, { src: Record<string, string> }>)[asset]
    : undefined
  const path = entry?.src[FRAME_WIDTH]
  if (!path) throw new AppError(400, 'BAD_REQUEST')
  return readFile(new URL(`../../../../packages/assets/public/${path}`, import.meta.url))
}

const usedBy = async (db: PoolClient, user: string) =>
  (await db.query(COUNT_PICTURES, [user])).rows[0].used as number

/** Films for the library, whoever pays for it. Nothing when this server cannot film. */
export function createFilmer(deps: Deps): Filmer | null {
  const { env, logger, fetchFn, pool, files, rules, limitsOf } = deps
  const found = env.flags.createMode === 'on' ? chatKey(env) : undefined
  if (!found) return null
  const apiKey: string = found
  const run =
    (user: string) =>
    <T>(act: (db: PoolClient) => Promise<T>) =>
      withUserScope(pool, user, act)

  async function placeOf(user: string, asset: string) {
    const own = readOwnAsset(asset)
    if (!own) return gamePlace(asset)
    const place = await run(user)((db) => findPicture(db, user, own.id))
    // Somebody's own art is only shown to an AI when they said so.
    if (place.kind !== 'place' || !(place.isDrawn || place.isStyle))
      throw new AppError(403, 'FORBIDDEN')
    const { neutral } = place.files
    const file = neutral && (await files.read(uploadOf(place.id, neutral, FRAME_WIDTH)))
    if (!file) throw new AppError(422, 'PICTURE_GONE')
    return new Uint8Array(await new Response(file).arrayBuffer())
  }

  async function prepare(user: string, key: string, order: ClipOrder) {
    const model = rules.models.find(({ id }) => id === order.model)
    if (!model) throw new AppError(400, 'BAD_REQUEST')
    const { prior, used } = await run(user)(async (db) => {
      const { rows } = await db.query(
        'SELECT id FROM library_items WHERE user_id=$1 AND request_key=$2',
        [user, key],
      )
      return { prior: rows[0]?.id as string | undefined, used: await usedBy(db, user) }
    })
    if (prior) return { id: prior }
    if (checkSafeText(`${order.name} ${order.wish}`)) throw new AppError(422, 'CONTENT_REFUSED')
    const { pictures: limit } = await limitsOf(user)
    if (used >= limit) throw new AppError(409, 'QUOTA_EXCEEDED')
    const picture = await asFirstFrame(await placeOf(user, order.place))
    return { user, key, order, model, picture, limit }
  }

  /** The file first: a note about a film that is missing would stop the story it is in. */
  async function keep({ user, key, order, limit }: FilmJob, bytes: Uint8Array<ArrayBuffer>) {
    const onFailure = (reason: string) => logger.warn({ reason }, 'clip_not_watched')
    // Nobody else sees it yet, so without an answer the look at publishing is enough.
    const verdict = await watchClip({ env, fetchFn, onFailure }, bytes)
    if (verdict?.refuse) throw new AppError(422, 'CONTENT_REFUSED')
    const id = randomUUID()
    const data: ClipData = { isChecked: verdict !== null, isOut: false }
    await files.save(filmOf(id), bytes)
    await run(user)(async (db) => {
      // Counted under a lock, so two of them cannot share the last place.
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,3))', [user])
      if ((await usedBy(db, user)) >= limit) throw new AppError(409, 'QUOTA_EXCEEDED')
      await db.query(
        `INSERT INTO library_items(id,user_id,request_key,kind,name,data) VALUES($1,$2,$3,'clip',$4,$5)`,
        [id, user, key, order.name, data],
      )
    }).catch(async (error) => {
      await removeFilm(files, id)
      throw error
    })
    return id
  }

  const record = (job: FilmJob, outcome: string, usd: number | null, ms: number) => {
    logger.info({ model: job.model.id, outcome, usd, durationMs: ms }, 'clip_filmed')
    return run(job.user)((db) =>
      db.query(
        `INSERT INTO ai_usage(user_id,purpose,model,outcome,input_tokens,output_tokens,usd,duration_ms)
         VALUES($1,'clip',$2,$3,0,0,$4,$5)`,
        [job.user, job.model.id, outcome, (usd ?? 0).toFixed(6), ms],
      ),
    ).catch((error: unknown) => logger.warn({ err: error }, 'ai_usage_not_recorded'))
  }

  async function film(job: FilmJob): Promise<OrderOutcome> {
    const start = performance.now()
    const wanted = { picture: job.picture, wish: job.order.wish }
    let usd: number | null = null
    let result: OrderOutcome['result']
    try {
      const filmed = await filmClip(wanted, job.model, { apiKey, rules, fetchFn })
      usd = filmed.usd
      if (!filmed.bytes) {
        const { why } = filmed
        logger.warn({ model: job.model.id, why }, 'clip_not_made')
        throw AGAINST_ITS_RULES.test(why ?? '')
          ? new AppError(422, 'CONTENT_REFUSED')
          : new AppError(502, 'INTERNAL_ERROR')
      }
      result = { id: await keep(job, filmed.bytes) }
    } catch (error) {
      result = { error: error instanceof AppError ? error.code : 'INTERNAL_ERROR' }
      logger.warn({ model: job.model.id, err: error }, 'filming_failed')
    }
    const outcome = 'id' in result ? 'done' : result.error
    await record(job, outcome, usd, Math.round(performance.now() - start))
    return { usd, result }
  }

  return { prepare, film }
}
