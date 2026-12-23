import { Slug, SoloTurnRequest, SoloTurnResponse } from '@ep/contracts'
import { getSoloStory, loadSoloRules } from '@ep/scenarios'
import type { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { InvalidSoloMoveError, playSoloTurn } from '../domain/soloPlay.ts'
import { AppError } from '../lib/errors.ts'

const MAX_BODY_BYTES = 16 * 1024

/** Stateless: the player's device keeps the position, so a turn can be repeated safely. */
export function registerSoloRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
): void {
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
      return c.json(SoloTurnResponse.parse(playSoloTurn(story, turn.data.move, loadSoloRules())))
    } catch (error) {
      if (error instanceof InvalidSoloMoveError) throw new AppError(409, 'INVALID_PHASE')
      throw error
    }
  })
}
