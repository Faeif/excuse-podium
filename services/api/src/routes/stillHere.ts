import { RoomCode } from '@ep/contracts'
import type { Hono } from 'hono'
import { z } from 'zod'
import {
  enforceLimit,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
} from '../adapters/distributedLimits.ts'
import type { OpenRoomIndex } from '../adapters/openRooms.ts'
import { extractClientIp } from '../domain/clientIp.ts'
import { comeBack, depart } from '../domain/departure.ts'
import { extractBearerToken } from '../domain/roomToken.ts'
import { AppError } from '../lib/errors.ts'
import { authenticatePlayer, isRoomHost, type RoomRealtimeDeps } from './sse.ts'

/** A classroom behind one address, four times a minute each. */
const BEATS_PER_MINUTE = 1200
const StillHere = z.object({ streamId: z.uuid() }).strict()

/**
 * Every page says it is still there; whoever stops is gone. The others notice, so it needs no
 * timer on the server and works whichever instance answers.
 */
export function registerStillHereRoute<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: RoomRealtimeDeps & { openRooms: OpenRoomIndex; rateLimiter?: RateLimiterStore | undefined },
): void {
  const { store, openRooms } = deps
  const rateLimiter = deps.rateLimiter ?? new InMemoryRateLimiterStore()

  app.post('/api/rooms/:code/here', async (c) => {
    await enforceLimit(
      rateLimiter,
      'room-here',
      extractClientIp(c.req.raw, deps.ipOptions),
      BEATS_PER_MINUTE,
      60_000,
    )
    const code = RoomCode.safeParse(c.req.param('code').toUpperCase()).data
    const body = StillHere.safeParse(await c.req.json().catch(() => null))
    if (!code || !body.success) throw new AppError(400, 'BAD_REQUEST')
    const snapshot = await store.getSnapshot(code)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')

    const session = await deps.getHostSession(c.req.raw)
    const token = extractBearerToken(c.req.header('authorization'))
    const player = await authenticatePlayer(token, code, deps)
    const isHost = session !== null && isRoomHost(snapshot, session.userId)
    // Apart, the host plays too, on the same page.
    const ids = [...(isHost ? [session.userId] : []), ...(player ? [player.playerId] : [])]
    if (ids.length === 0) throw new AppError(401, 'UNAUTHORIZED')

    await openRooms.keepStream(body.data.streamId)
    if (snapshot.mode !== 'online' || snapshot.phase === 'CLOSED') return c.body(null, 204)
    if (isHost) await openRooms.keepListed(code)
    for (const id of ids) {
      await openRooms.sayHere(code, id)
      const isBack = snapshot.players.some((other) => other.id === id && !other.connected)
      if (isBack) await comeBack(store, code, id)
    }
    const connected = snapshot.players.filter((other) => other.connected).map(({ id }) => id)
    for (const id of await openRooms.whoIsMissing(code, connected)) {
      await depart(store, code, id, 'disconnect')
    }
    return c.body(null, 204)
  })
}
