import { CommentRequest, CommentResponse, RoomCode, saysWholeWord } from '@ep/contracts'
import type { Hono } from 'hono'
import { z } from 'zod'
import commentFilter from '../../../../packages/scenarios/comment-filter.json' with { type: 'json' }
import type { RedisRoomStore, RoomPubSubHub } from '../adapters/pubsub.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import { checkSafeText } from '../domain/textSafety.ts'
import { AppError } from '../lib/errors.ts'

const { blocked } = z.object({ blocked: z.array(z.string().min(1)) }).parse(commentFilter)

export type CommentRouteDeps = {
  store: Pick<RedisRoomStore, 'getSnapshot' | 'isPlayerKicked' | 'claimCommentTurn'>
  hub: Pick<RoomPubSubHub, 'postComment'>
  roomTokenSecret: string
}

const isFitForBigScreen = (text: string) =>
  checkSafeText(text) === null && !blocked.some((word) => saysWholeWord(text, word))

export function registerCommentRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: CommentRouteDeps,
): void {
  app.post('/api/rooms/:code/comments', async (c) => {
    const code = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!code.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const token = extractBearerToken(c.req.header('authorization'))
    const claims = token ? verifyPlayerToken(token, deps.roomTokenSecret) : null
    if (!claims || claims.roomCode !== code.data) throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (await deps.store.isPlayerKicked(code.data, claims.playerId)) {
      throw new AppError(401, 'INVALID_ROOM_TOKEN')
    }

    const snapshot = await deps.store.getSnapshot(code.data)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
    if (snapshot.phase === 'CLOSED') throw new AppError(409, 'INVALID_PHASE')
    const author = snapshot.players.find(({ id }) => id === claims.playerId)
    if (!author || (author.role !== 'jury' && author.role !== 'defendant')) {
      throw new AppError(403, 'FORBIDDEN')
    }

    const { heckleMaxChars, heckleCooldownSeconds } = snapshot.rules.limits
    const body = CommentRequest.safeParse(await c.req.json().catch(() => null))
    if (!body.success || [...body.data.text].length > heckleMaxChars) {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const { text } = body.data
    if (!isFitForBigScreen(text)) throw new AppError(422, 'BAD_REQUEST')
    if (!(await deps.store.claimCommentTurn(code.data, author.id, heckleCooldownSeconds))) {
      throw new AppError(429, 'RATE_LIMITED')
    }
    await deps.hub.postComment(code.data, author.displayName, text)
    return c.json(CommentResponse.parse({ text, cooldownSeconds: heckleCooldownSeconds }), 201)
  })
}
