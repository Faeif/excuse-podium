import { DoorChange, OpenRooms, ROOM_PEOPLE, RoomCode } from '@ep/contracts'
import type { Hono } from 'hono'
import {
  enforceLimit,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
} from '../adapters/distributedLimits.ts'
import type { OpenRoomIndex } from '../adapters/openRooms.ts'
import type { RedisRoomStore } from '../adapters/pubsub.ts'
import { type ClientIpOptions, extractClientIp } from '../domain/clientIp.ts'
import { changeRoom, depart } from '../domain/departure.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import { AppError } from '../lib/errors.ts'
import type { HostSession } from './sse.ts'

const LISTS_PER_MINUTE = 60
const CHANGES_PER_MINUTE = 60

export type RoomDoorDeps = {
  store: RedisRoomStore
  openRooms: OpenRoomIndex
  roomTokenSecret: string
  getHostSession: (req: Request) => Promise<HostSession | null>
  rateLimiter?: RateLimiterStore | undefined
  ipOptions?: ClientIpOptions | undefined
}

function codeOf(raw: string): string {
  const code = RoomCode.safeParse(raw.toUpperCase())
  if (!code.success) throw new AppError(404, 'ROOM_NOT_FOUND')
  return code.data
}

/** Finding a room among strangers, who may come in, and walking out again. */
export function registerRoomDoorRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  {
    store,
    openRooms,
    roomTokenSecret,
    getHostSession,
    rateLimiter: providedLimiter,
    ipOptions,
  }: RoomDoorDeps,
): void {
  const rateLimiter = providedLimiter ?? new InMemoryRateLimiterStore()

  app.get('/api/open-rooms', async (c) => {
    await enforceLimit(
      rateLimiter,
      'open-rooms-list',
      extractClientIp(c.req.raw, ipOptions),
      LISTS_PER_MINUTE,
      60_000,
    )
    return c.json(OpenRooms.parse({ rooms: await openRooms.list() }))
  })

  app.post('/api/rooms/:code/door', async (c) => {
    const code = codeOf(c.req.param('code'))
    const host = await getHostSession(c.req.raw)
    if (!host) throw new AppError(401, 'UNAUTHORIZED')
    await enforceLimit(rateLimiter, 'room-door', host.userId, CHANGES_PER_MINUTE, 60_000)
    const wanted = DoorChange.safeParse(await c.req.json().catch(() => null))
    if (!wanted.success) throw new AppError(400, 'BAD_REQUEST')
    const saved = await changeRoom(store, code, (snapshot, stamp) => {
      if (!snapshot.players.some(({ role, id }) => role === 'host' && id === host.userId)) {
        throw new AppError(403, 'FORBIDDEN')
      }
      if (snapshot.phase === 'CLOSED') throw new AppError(409, 'INVALID_PHASE')
      const door = {
        ...(snapshot.door ?? { maxPeople: ROOM_PEOPLE.max, isListed: false, isLocked: false }),
        ...wanted.data,
      }
      const next = { ...snapshot, ...stamp, door }
      return { next, event: { type: 'room.snapshot', roomCode: code, ...stamp, snapshot: next } }
    })
    await openRooms.setListed(code, saved.door?.isListed ?? false)
    return c.json({ door: saved.door })
  })

  app.post('/api/rooms/:code/leave', async (c) => {
    const code = codeOf(c.req.param('code'))
    const token = extractBearerToken(c.req.header('authorization'))
    const player = token && verifyPlayerToken(token, roomTokenSecret)
    if (!player || player.roomCode !== code) throw new AppError(401, 'INVALID_ROOM_TOKEN')
    await depart(store, code, player.playerId, 'left')
    return c.body(null, 204)
  })
}
