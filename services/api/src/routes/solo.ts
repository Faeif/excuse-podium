import { Slug, SoloTurnRequest, SoloTurnResponse } from '@ep/contracts'
import { getSoloStory, loadSoloRules } from '@ep/scenarios'
import type { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { askListener } from '../domain/soloJudge.ts'
import { InvalidSoloMoveError, playSoloTurn } from '../domain/soloPlay.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import type { Logger } from '../lib/logger.ts'
import { extractClientIp } from './rooms.ts'

const MAX_BODY_BYTES = 16 * 1024
const MINUTE_MS = 60_000
/** Nobody signs in to play solo, so these cap what one visitor, and everyone together, can spend. */
const AI_REPLIES_PER_VISITOR = 12
const AI_REPLIES_IN_TOTAL = 120

interface SoloRouteDeps {
  env: ApiEnv
  logger?: Pick<Logger, 'warn'>
  fetchFn?: typeof fetch
}

/** Stateless: the player's device keeps the position, so a turn can be repeated safely. */
export function registerSoloRoutes(
  app: Hono<{ Variables: { requestId: string } }>,
  { env, logger, fetchFn }: SoloRouteDeps,
): void {
  const visitorLimiter = new SlidingWindowLimiter(AI_REPLIES_PER_VISITOR, MINUTE_MS)
  const totalLimiter = new SlidingWindowLimiter(AI_REPLIES_IN_TOTAL, MINUTE_MS)
  const limitBody = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
      throw new AppError(400, 'BAD_REQUEST')
    },
  })

  app.post('/api/solo/:id', limitBody, async (c) => {
    const id = Slug.safeParse(c.req.param('id'))
    const turn = SoloTurnRequest.safeParse(await c.req.json().catch(() => null))
    if (!turn.success) throw new AppError(400, 'BAD_REQUEST')
    const story = id.success ? getSoloStory(id.data, turn.data.locale) : null
    if (!story) throw new AppError(404, 'NOT_FOUND')
    try {
      const { locale, move } = turn.data
      const played = await playSoloTurn(story, move, loadSoloRules(), async (heard) => {
        const allowed =
          visitorLimiter.allow(extractClientIp(c.req.raw)) && totalLimiter.allow('all')
        if (!allowed) return null
        const onFailure = (reason: string) =>
          logger?.warn({ requestId: c.get('requestId'), reason }, 'solo_reply_failed')
        return askListener({ ...heard, story, locale }, { env, fetchFn, onFailure })
      })
      return c.json(SoloTurnResponse.parse(played))
    } catch (error) {
      if (error instanceof InvalidSoloMoveError) throw new AppError(409, 'INVALID_PHASE')
      throw error
    }
  })
}
