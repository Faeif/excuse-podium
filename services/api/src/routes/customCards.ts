import { randomUUID } from 'node:crypto'
import {
  CustomCardCreateRequest,
  type CustomCardEntry,
  CustomCardModerateRequest,
  CustomCardSingleResponse,
  CustomCardsResponse,
  RoomCode,
  saysWholeWord,
} from '@ep/contracts'
import type { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import commentFilter from '../../../../packages/scenarios/comment-filter.json' with { type: 'json' }
import {
  enforceLimit,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
} from '../adapters/distributedLimits.ts'
import type { RedisRoomStore } from '../adapters/pubsub.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import { checkSafeText } from '../domain/textSafety.ts'
import { AppError } from '../lib/errors.ts'
import type { HostSession } from './sse.ts'

const { blocked } = z.object({ blocked: z.array(z.string().min(1)) }).parse(commentFilter)

const isFitForDeck = (word: string) =>
  checkSafeText(word) === null && !blocked.some((bad) => saysWholeWord(word, bad))

export type CustomCardRouteDeps = {
  store: Pick<
    RedisRoomStore,
    'getSnapshot' | 'isPlayerKicked' | 'listCustomCards' | 'addCustomCard' | 'moderateCustomCard'
  >
  roomTokenSecret: string
  getHostSession: (req: Request) => Promise<HostSession | null>
  rateLimiter?: RateLimiterStore | undefined
}

export function registerCustomCardRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: CustomCardRouteDeps,
): void {
  const rateLimiter = deps.rateLimiter ?? new InMemoryRateLimiterStore()
  const limitBody = bodyLimit({
    maxSize: 4096,
    onError: () => {
      throw new AppError(400, 'BAD_REQUEST')
    },
  })

  app.post('/api/rooms/:code/cards/custom', limitBody, async (c) => {
    const parsedCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!parsedCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const roomCode = parsedCode.data
    const token = extractBearerToken(c.req.header('authorization'))
    const claims = token ? verifyPlayerToken(token, deps.roomTokenSecret) : null
    if (!claims || claims.roomCode !== roomCode) throw new AppError(401, 'INVALID_ROOM_TOKEN')
    await enforceLimit(
      rateLimiter,
      'custom-card-create',
      `${roomCode}:${claims.playerId}`,
      10,
      60_000,
    )
    if (await deps.store.isPlayerKicked(roomCode, claims.playerId)) {
      throw new AppError(401, 'INVALID_ROOM_TOKEN')
    }
    const snapshot = await deps.store.getSnapshot(roomCode)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
    if (snapshot.phase === 'CLOSED') throw new AppError(409, 'INVALID_PHASE')

    const author = snapshot.players.find(
      (candidate) => candidate.id === claims.playerId && candidate.connected,
    )
    if (!author || (author.role !== 'jury' && author.role !== 'defendant')) {
      throw new AppError(403, 'FORBIDDEN')
    }

    const parsedBody = CustomCardCreateRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsedBody.success) throw new AppError(400, 'BAD_REQUEST')
    const { kind, word } = parsedBody.data
    if ([...word].length > snapshot.rules.limits.createCardMaxChars) {
      throw new AppError(400, 'BAD_REQUEST')
    }
    if (!isFitForDeck(word)) {
      throw new AppError(422, 'BAD_REQUEST')
    }

    const entry: CustomCardEntry = {
      id: randomUUID(),
      kind,
      word,
      authorPlayerId: author.id,
      authorName: author.displayName,
      status: 'pending',
      createdAt: Date.now(),
    }
    const added = await deps.store.addCustomCard(roomCode, entry)
    if (added.status === 'quota_exceeded') {
      throw new AppError(409, 'QUOTA_EXCEEDED')
    }
    return c.json(
      CustomCardSingleResponse.parse({ card: added.card }),
      added.status === 'duplicate' ? 200 : 201,
    )
  })

  app.get('/api/rooms/:code/cards/custom', async (c) => {
    const parsedCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!parsedCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const roomCode = parsedCode.data
    const token = extractBearerToken(c.req.header('authorization'))
    const snapshot = await deps.store.getSnapshot(roomCode)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')

    let isHost = false
    let viewerPlayerId: string | null = null
    if (token) {
      const claims = verifyPlayerToken(token, deps.roomTokenSecret)
      if (!claims || claims.roomCode !== roomCode) throw new AppError(401, 'INVALID_ROOM_TOKEN')
      if (await deps.store.isPlayerKicked(roomCode, claims.playerId)) {
        throw new AppError(401, 'INVALID_ROOM_TOKEN')
      }
      viewerPlayerId = claims.playerId
    } else {
      const host = await deps.getHostSession(c.req.raw)
      if (!host) throw new AppError(401, 'INVALID_ROOM_TOKEN')
      if (!snapshot.players.some((p) => p.role === 'host' && p.id === host.userId)) {
        throw new AppError(403, 'FORBIDDEN')
      }
      isHost = true
    }

    const limiterKey = isHost ? 'host' : (viewerPlayerId ?? 'anon')
    await enforceLimit(rateLimiter, 'custom-card-list', `${roomCode}:${limiterKey}`, 60, 60_000)

    const allCards = await deps.store.listCustomCards(roomCode)
    const visible = isHost
      ? allCards
      : allCards.filter(
          (card) => card.status === 'approved' || card.authorPlayerId === viewerPlayerId,
        )
    return c.json(CustomCardsResponse.parse({ cards: visible }))
  })

  app.post('/api/rooms/:code/cards/custom/:cardId/moderate', limitBody, async (c) => {
    const parsedCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!parsedCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const roomCode = parsedCode.data

    const host = await deps.getHostSession(c.req.raw)
    if (!host) throw new AppError(401, 'UNAUTHORIZED')
    await enforceLimit(
      rateLimiter,
      'custom-card-moderate',
      `${roomCode}:${host.userId}`,
      40,
      60_000,
    )

    const snapshot = await deps.store.getSnapshot(roomCode)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
    if (!snapshot.players.some((p) => p.role === 'host' && p.id === host.userId)) {
      throw new AppError(403, 'FORBIDDEN')
    }

    const parsedBody = CustomCardModerateRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsedBody.success) throw new AppError(400, 'BAD_REQUEST')

    const cardId = c.req.param('cardId').trim()
    if (!cardId || cardId.length > 64) throw new AppError(400, 'BAD_REQUEST')

    const updated = await deps.store.moderateCustomCard(roomCode, cardId, parsedBody.data.decision)
    if (!updated) throw new AppError(404, 'NOT_FOUND')
    return c.json(CustomCardSingleResponse.parse({ card: updated }))
  })
}
