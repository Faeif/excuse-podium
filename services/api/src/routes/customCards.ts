import { randomUUID } from 'node:crypto'
import {
  type CustomCardEntry,
  CustomCardListResponse,
  CustomCardModerateRequest,
  CustomCardSubmitRequest,
  RoomCode,
  saysWholeWord,
} from '@ep/contracts'
import type { Hono } from 'hono'
import { z } from 'zod'
import commentFilter from '../../../../packages/scenarios/comment-filter.json' with { type: 'json' }
import type { RedisRoomStore } from '../adapters/pubsub.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import { checkSafeText } from '../domain/textSafety.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import { AppError } from '../lib/errors.ts'
import type { HostSession } from './sse.ts'

const { blocked } = z.object({ blocked: z.array(z.string().min(1)) }).parse(commentFilter)

export interface CustomCardStore {
  list(roomCode: string): Promise<CustomCardEntry[]>
  add(roomCode: string, entry: CustomCardEntry): Promise<void>
  moderate(
    roomCode: string,
    cardId: string,
    decision: 'approved' | 'rejected',
  ): Promise<CustomCardEntry | null>
}

export function createInMemoryCustomCardStore(): CustomCardStore {
  const rooms = new Map<string, CustomCardEntry[]>()
  return {
    async list(roomCode) {
      return [...(rooms.get(roomCode) ?? [])]
    },
    async add(roomCode, entry) {
      const next = [...(rooms.get(roomCode) ?? []), entry].slice(-100)
      rooms.set(roomCode, next)
    },
    async moderate(roomCode, cardId, decision) {
      const current = rooms.get(roomCode) ?? []
      const idx = current.findIndex((card) => card.id === cardId)
      if (idx === -1) return null
      const item = current[idx]
      if (!item) return null
      const updated: CustomCardEntry = { ...item, status: decision }
      const next = [...current]
      next[idx] = updated
      rooms.set(roomCode, next)
      return updated
    },
  }
}

export type CustomCardRouteDeps = {
  store: Pick<RedisRoomStore, 'getSnapshot' | 'isPlayerKicked'>
  roomTokenSecret: string
  getHostSession: (req: Request) => Promise<HostSession | null>
  customCards?: CustomCardStore
}

function isCardSafe(word: string): boolean {
  return checkSafeText(word) === null && !blocked.some((bad) => saysWholeWord(word, bad))
}

export function registerCustomCardRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: CustomCardRouteDeps,
): void {
  const cardStore = deps.customCards ?? createInMemoryCustomCardStore()
  const submitLimiter = new SlidingWindowLimiter(10, 60_000)

  app.post('/api/rooms/:code/cards/custom', async (c) => {
    const parsedCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!parsedCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const roomCode = parsedCode.data

    const token = extractBearerToken(c.req.header('authorization'))
    const claims = token ? verifyPlayerToken(token, deps.roomTokenSecret) : null
    if (!claims || claims.roomCode !== roomCode) {
      throw new AppError(401, 'INVALID_ROOM_TOKEN')
    }
    if (claims.role !== 'jury' && claims.role !== 'defendant') {
      throw new AppError(403, 'FORBIDDEN')
    }
    if (await deps.store.isPlayerKicked(roomCode, claims.playerId)) {
      throw new AppError(401, 'INVALID_ROOM_TOKEN')
    }
    if (!submitLimiter.allow(`${roomCode}:${claims.playerId}`)) {
      throw new AppError(429, 'RATE_LIMITED')
    }

    const snapshot = await deps.store.getSnapshot(roomCode)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
    if (snapshot.phase === 'CLOSED') throw new AppError(409, 'INVALID_PHASE')

    const parsed = CustomCardSubmitRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    if ([...parsed.data.word].length > snapshot.rules.limits.createCardMaxChars) {
      throw new AppError(400, 'BAD_REQUEST')
    }
    if (!isCardSafe(parsed.data.word)) {
      throw new AppError(422, 'BAD_REQUEST')
    }

    const author = snapshot.players.find((p) => p.id === claims.playerId)
    if (!author) throw new AppError(403, 'FORBIDDEN')

    const entry: CustomCardEntry = {
      id: `cc_${randomUUID().slice(0, 12)}`,
      kind: parsed.data.kind,
      word: parsed.data.word,
      submittedByPlayerId: author.id,
      submittedByName: author.displayName,
      status: 'pending',
      createdAt: Date.now(),
    }
    await cardStore.add(roomCode, entry)
    return c.json(entry, 201)
  })

  app.get('/api/rooms/:code/cards/custom', async (c) => {
    const parsedCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!parsedCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const roomCode = parsedCode.data

    const snapshot = await deps.store.getSnapshot(roomCode)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')

    const authHeader = c.req.header('authorization')
    const cards = await cardStore.list(roomCode)

    if (!authHeader) {
      const host = await deps.getHostSession(c.req.raw)
      if (!host) throw new AppError(401, 'INVALID_ROOM_TOKEN')
      if (!snapshot.players.some((p) => p.role === 'host' && p.id === host.userId)) {
        throw new AppError(403, 'FORBIDDEN')
      }
      return c.json(CustomCardListResponse.parse({ cards }))
    }

    const token = extractBearerToken(authHeader)
    const claims = token ? verifyPlayerToken(token, deps.roomTokenSecret) : null
    if (!claims || claims.roomCode !== roomCode) {
      throw new AppError(401, 'INVALID_ROOM_TOKEN')
    }
    const visible = cards.filter(
      (card) => card.status === 'approved' || card.submittedByPlayerId === claims.playerId,
    )
    return c.json(CustomCardListResponse.parse({ cards: visible }))
  })

  app.post('/api/rooms/:code/cards/custom/:cardId/moderate', async (c) => {
    const parsedCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!parsedCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const roomCode = parsedCode.data
    const cardId = c.req.param('cardId')

    const host = await deps.getHostSession(c.req.raw)
    if (!host) throw new AppError(401, 'UNAUTHORIZED')

    const snapshot = await deps.store.getSnapshot(roomCode)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
    if (!snapshot.players.some((p) => p.role === 'host' && p.id === host.userId)) {
      throw new AppError(403, 'FORBIDDEN')
    }

    const parsed = CustomCardModerateRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')

    const updated = await cardStore.moderate(roomCode, cardId, parsed.data.decision)
    if (!updated) throw new AppError(404, 'NOT_FOUND')
    return c.json(updated)
  })
}
