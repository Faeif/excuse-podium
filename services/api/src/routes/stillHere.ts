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

    // Avoid host session DB/Redis lookups for anonymous QR players sending only a Bearer room token.
    const mayHaveHostSession = Boolean(
      c.req.header('cookie') || c.req.header('x-test-user') || !c.req.header('authorization'),
    )
    const token = extractBearerToken(c.req.header('authorization'))
    const [session, player] = await Promise.all([
      mayHaveHostSession ? deps.getHostSession(c.req.raw) : Promise.resolve(null),
      authenticatePlayer(token, code, deps),
    ])
    const isHost = session !== null && isRoomHost(snapshot, session.userId)
    // Apart, the host plays too, on the same page.
    const ids = [...(isHost ? [session.userId] : []), ...(player ? [player.playerId] : [])]
    if (ids.length === 0) throw new AppError(401, 'UNAUTHORIZED')

    const isOnline = snapshot.mode === 'online' && snapshot.phase !== 'CLOSED'
    const connected = isOnline
      ? snapshot.players.filter((other) => other.connected).map(({ id }) => id)
      : []

    const missing = await openRooms.recordHeartbeat({
      code,
      streamId: body.data.streamId,
      actorIds: ids,
      connectedIds: connected,
      isHost,
      isOnline,
    })

    if (!isOnline) return c.body(null, 204)

    for (const id of ids) {
      const isBack = snapshot.players.some((other) => other.id === id && !other.connected)
      if (isBack) await comeBack(store, code, id)
    }
    for (const id of missing) {
      await depart(store, code, id, 'disconnect')
    }
    return c.body(null, 204)
  })
}
