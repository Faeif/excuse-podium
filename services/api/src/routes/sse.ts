import {
  type DeckContent,
  RoomCode,
  RoomPhase,
  type RoomSnapshot,
  type SSEEvent,
} from '@ep/contracts'
import type { Hono } from 'hono'
import { z } from 'zod'
import type { OpenRoomIndex } from '../adapters/openRooms.ts'
import {
  formatSseFrame,
  type RedisRoomStore,
  type RoomPubSubHub,
  type SseSubscriber,
} from '../adapters/pubsub.ts'
import { comeBack, depart } from '../domain/departure.ts'
import { applyHostPhaseAction, type HostPhaseAction, markDefendantReady } from '../domain/fsm.ts'
import { followStory, type StoryMaps } from '../domain/roomStory.ts'
import {
  extractBearerToken,
  type PlayerTokenClaims,
  verifyPlayerToken,
} from '../domain/roomToken.ts'
import { roomSituationIds } from '../domain/situations.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import { AppError } from '../lib/errors.ts'
import { challengeOptions, loadGameDecks } from './cards.ts'

export type HostSession = { userId: string }

export type RoomRealtimeDeps = {
  store: RedisRoomStore
  hub: RoomPubSubHub
  roomTokenSecret: string
  getHostSession: (req: Request) => Promise<HostSession | null>
  onResultsReached?: (snapshot: RoomSnapshot, hostUserId: string) => Promise<void> | void
  pingIntervalMs?: number
  maxConnectionsPerIp?: number
  storyMaps?: StoryMaps
  openRooms?: OpenRoomIndex
}

const PhaseActionBody = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('advance'), targetPhase: RoomPhase.optional() }).strict(),
  z.object({ kind: z.literal('pause') }).strict(),
  z.object({ kind: z.literal('extend'), extraSeconds: z.number().int().min(1).max(120) }).strict(),
  z
    .object({
      kind: z.literal('close'),
      reason: z.enum(['host_closed', 'idle_timeout', 'finished']).optional(),
    })
    .strict(),
])

const IDEM_KEY_RE = /^[a-zA-Z0-9._:-]{1,64}$/
const DEFAULT_MAX_SSE_PER_IP = 120

function parseIdempotencyKey(raw: string | undefined): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  if (!IDEM_KEY_RE.test(trimmed)) throw new AppError(400, 'BAD_REQUEST')
  return trimmed
}

function parseRoomCode(raw: string): string {
  const parsed = RoomCode.safeParse(raw.toUpperCase())
  if (!parsed.success) throw new AppError(400, 'ROOM_NOT_FOUND')
  return parsed.data
}

function isRoomHost(snapshot: RoomSnapshot, userId: string): boolean {
  return snapshot.players.some((p) => p.role === 'host' && p.id === userId)
}

/** Apart, nobody sees who walked away, so the room itself keeps track of who is still there. */
function followPresence(
  { store, openRooms }: RoomRealtimeDeps,
  { code, mode, players }: RoomSnapshot,
  ids: string[],
) {
  if (!openRooms || mode !== 'online') return null
  const hostId = players.find(({ role }) => role === 'host')?.id
  const quietly = (work: Promise<unknown>) => void work.catch(() => undefined)
  const stay = () => {
    for (const id of ids) quietly(openRooms.sayHere(code, id))
    if (hostId && ids.includes(hostId)) quietly(openRooms.keepListed(code))
  }
  const goIfStillAway = async () => {
    for (const id of ids) {
      if (!(await openRooms.isHere(code, id))) await depart(store, code, id, 'disconnect')
    }
  }
  return {
    arrive: () => {
      stay()
      for (const id of ids) quietly(comeBack(store, code, id))
    },
    stay,
    leave: () => {
      setTimeout(() => quietly(goIfStillAway()), (openRooms.presenceSeconds + 1) * 1000).unref()
    },
  }
}

function extractStreamToken(req: Request): string | null {
  const bearer = extractBearerToken(req.headers.get('authorization') ?? undefined)
  if (bearer) return bearer
  const url = new URL(req.url)
  return url.searchParams.get('token')?.trim() || null
}

function extractClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || req.headers.get('x-real-ip')?.trim() || 'local'
}

/** With the host gone, any speaker may start the next round, so nobody is left waiting. */
function mayStandIn(snapshot: RoomSnapshot, playerId: string, action: HostPhaseAction): boolean {
  const { mode, phase, players } = snapshot
  const isWaiting = phase === 'LOBBY' || phase === 'RESULTS'
  return (
    mode === 'online' &&
    isWaiting &&
    action.kind === 'advance' &&
    action.targetPhase === undefined &&
    players.some(({ role, connected }) => role === 'host' && !connected) &&
    players.some(({ id, role, connected }) => id === playerId && role === 'defendant' && connected)
  )
}

async function authenticatePlayer(
  token: string | null,
  code: string,
  deps: RoomRealtimeDeps,
): Promise<PlayerTokenClaims | null> {
  if (!token) return null
  const claims = verifyPlayerToken(token, deps.roomTokenSecret)
  if (!claims || claims.roomCode !== code) throw new AppError(401, 'INVALID_ROOM_TOKEN')
  if (await deps.store.isPlayerKicked(code, claims.playerId)) {
    throw new AppError(401, 'INVALID_ROOM_TOKEN')
  }
  return claims
}

async function commitWithRetry(
  code: string,
  deps: RoomRealtimeDeps,
  compute: (snap: RoomSnapshot, nowMs: number) => ReturnType<typeof applyHostPhaseAction>,
  opts?: {
    idempotencyScopeKey?: string | null
    assertSnapshot?: (snap: RoomSnapshot) => void
    deadlineGuard?: { phase: 'PREP' | 'CHALLENGE'; playerId: string; seat: number }
    challengeDeck?: DeckContent
  },
): Promise<{ snapshot: RoomSnapshot; event?: SSEEvent; deduplicated?: true }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const snapshot = await deps.store.getSnapshot(code)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')

    opts?.assertSnapshot?.(snapshot)

    const result = compute(snapshot, Date.now())
    if (!result.ok) {
      throw new AppError(result.code === 'BAD_REQUEST' ? 400 : 409, result.code)
    }
    if (result.noop) {
      return { snapshot: result.next, deduplicated: true }
    }

    let next = result.next
    const extraEvents: SSEEvent[] = []
    const isLeavingChallenge =
      snapshot.phase === 'CHALLENGE' && next.phase !== 'CHALLENGE' && next.phase !== 'CLOSED'
    if (isLeavingChallenge && opts?.challengeDeck) {
      const selections = [...snapshot.challengeSelections]
      for (const player of snapshot.players) {
        if (
          player.role !== 'defendant' ||
          !player.connected ||
          player.seat < 1 ||
          player.seat > 16 ||
          selections.some((item) => item.seat === player.seat)
        )
          continue
        const first = challengeOptions(
          opts.challengeDeck,
          code,
          snapshot.challengeRound,
          player.seat,
          snapshot.rules.limits.challengeChoices,
        )[0]
        if (!first) continue
        const selection = { seat: player.seat, challengeId: first.id, autoPicked: true }
        selections.push(selection)
        extraEvents.push({
          type: 'challenge.picked',
          roomCode: code,
          seq: next.seq,
          serverNow: next.serverNow,
          ...selection,
        })
      }
      next = { ...next, challengeSelections: selections }
    }

    if (snapshot.phase === 'RESULTS' && next.phase === 'LOBBY') {
      if (deps.storyMaps) next = await followStory(next, snapshot, deps.storyMaps)
      // A phase event cannot say that seats and scores changed, so send the whole room too.
      const { code: roomCode, seq, serverNow } = next
      extraEvents.push({ type: 'room.snapshot', roomCode, seq, serverNow, snapshot: next })
    }

    const committed = await deps.store.commitTransition(
      snapshot.seq,
      next,
      result.event,
      result.deadlineMs,
      opts?.idempotencyScopeKey,
      undefined,
      opts?.deadlineGuard,
      extraEvents,
    )
    if (committed.status === 'ok') {
      return { snapshot: committed.snapshot, event: committed.event }
    }
    if (committed.status === 'deduplicated') {
      const latest = (await deps.store.getSnapshot(code)) ?? snapshot
      return { snapshot: latest, deduplicated: true }
    }
    if (committed.status === 'not_found') throw new AppError(404, 'ROOM_NOT_FOUND')
    if (committed.status === 'deadline_expired') throw new AppError(409, 'INVALID_PHASE')
    if (committed.status === 'revoked') throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (committed.status === 'forbidden') throw new AppError(403, 'FORBIDDEN')
  }
  throw new AppError(409, 'INVALID_PHASE')
}

export function registerRoomSseRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: RoomRealtimeDeps,
): void {
  const pingMs = deps.pingIntervalMs ?? 15_000
  const maxPerIp = deps.maxConnectionsPerIp ?? DEFAULT_MAX_SSE_PER_IP
  const readyLimiter = new SlidingWindowLimiter(12, 60_000)
  const sseCountByIp = new Map<string, number>()
  const encoder = new TextEncoder()
  // Only ids are read here, and both languages share them.
  const challengeDeck = loadGameDecks().th

  app.get('/api/rooms/:code/stream', async (c) => {
    const code = parseRoomCode(c.req.param('code'))
    const hostSession = await deps.getHostSession(c.req.raw)
    const streamToken = extractStreamToken(c.req.raw)
    if (!hostSession && !streamToken) {
      throw new AppError(401, 'UNAUTHORIZED')
    }

    const snapshot = await deps.store.getSnapshot(code)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')

    let subscriberPlayerId: string | undefined
    const present: string[] = []
    if (hostSession && isRoomHost(snapshot, hostSession.userId)) {
      subscriberPlayerId = hostSession.userId
      present.push(hostSession.userId)
      // Apart, the host plays too, on the same page.
      const own = streamToken ? verifyPlayerToken(streamToken, deps.roomTokenSecret) : null
      if (own?.roomCode === code) present.push(own.playerId)
    } else {
      const claims = await authenticatePlayer(streamToken, code, deps)
      if (!claims) throw new AppError(401, 'UNAUTHORIZED')
      subscriberPlayerId = claims.playerId
      present.push(claims.playerId)
    }
    const presence = followPresence(deps, snapshot, present)

    const ip = extractClientIp(c.req.raw)
    const activeForIp = sseCountByIp.get(ip) ?? 0
    if (activeForIp >= maxPerIp) {
      throw new AppError(429, 'RATE_LIMITED')
    }
    sseCountByIp.set(ip, activeForIp + 1)

    let cleanup = () => {}
    const stream = new ReadableStream<Uint8Array>(
      {
        async start(controller) {
          let closed = false
          let pingTimer: ReturnType<typeof setInterval> | null = null
          let snapshotSent = false
          const bufferedDuringHandshake: Array<{ seq: number; frame: string }> = []

          const safeEnqueue = (chunk: string): boolean => {
            if (closed) return false
            if (controller.desiredSize !== null && controller.desiredSize <= 0) {
              cleanup()
              return false
            }
            try {
              controller.enqueue(encoder.encode(chunk))
              return true
            } catch {
              cleanup()
              return false
            }
          }

          const subscriber: SseSubscriber = {
            playerId: subscriberPlayerId,
            write: (event, frame) => {
              if (!snapshotSent) {
                if (bufferedDuringHandshake.length < 16) {
                  bufferedDuringHandshake.push({ seq: event.seq, frame })
                }
                return true
              }
              return safeEnqueue(frame)
            },
            close: () => cleanup(),
          }

          cleanup = () => {
            if (closed) return
            closed = true
            c.req.raw.signal.removeEventListener('abort', cleanup)
            if (pingTimer) clearInterval(pingTimer)
            const cur = sseCountByIp.get(ip) ?? 1
            if (cur <= 1) sseCountByIp.delete(ip)
            else sseCountByIp.set(ip, cur - 1)
            void deps.hub.unsubscribe(code, subscriber)
            presence?.leave()
            try {
              controller.close()
            } catch {
              // Stream already closed by client abort
            }
          }

          if (c.req.raw.signal.aborted) {
            cleanup()
            return
          }
          c.req.raw.signal.addEventListener('abort', cleanup, { once: true })

          try {
            await deps.hub.subscribe(code, subscriber)
          } catch {
            cleanup()
            return
          }
          if (closed) {
            void deps.hub.unsubscribe(code, subscriber)
            return
          }

          // Re-read after subscribe, send snapshot FIRST, then flush strictly newer buffered events
          const latest = (await deps.store.getSnapshot(code)) ?? snapshot
          const initialEvent: SSEEvent = {
            type: 'room.snapshot',
            roomCode: latest.code,
            seq: latest.seq,
            serverNow: Date.now(),
            snapshot: latest,
          }
          if (!safeEnqueue(formatSseFrame(initialEvent))) return
          snapshotSent = true

          for (const pending of bufferedDuringHandshake) {
            if (pending.seq > latest.seq) {
              if (!safeEnqueue(pending.frame)) return
            }
          }
          bufferedDuringHandshake.length = 0
          presence?.arrive()

          pingTimer = setInterval(() => {
            if (safeEnqueue(':ping\n\n')) presence?.stay()
          }, pingMs)
        },
        cancel() {
          cleanup()
        },
      },
      { highWaterMark: 16 },
    )

    // Use c.newResponse so Hono v5 preserves X-Request-Id, CSP, HSTS, nosniff headers
    return c.newResponse(stream, 200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
  })

  app.post('/api/rooms/:code/phase', async (c) => {
    const code = parseRoomCode(c.req.param('code'))
    const hostSession = await deps.getHostSession(c.req.raw)
    const token = extractBearerToken(c.req.header('authorization'))
    const player = token ? await authenticatePlayer(token, code, deps) : null
    if (!hostSession && !player) throw new AppError(401, 'UNAUTHORIZED')

    let rawBody: unknown
    try {
      rawBody = await c.req.json()
    } catch {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const parsed = PhaseActionBody.safeParse(rawBody)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')

    const idemKey = parseIdempotencyKey(c.req.header('x-idempotency-key'))
    const action: HostPhaseAction = parsed.data
    const committed = await commitWithRetry(
      code,
      deps,
      (snap, now) =>
        applyHostPhaseAction(snap, action, now, {
          situationIds: roomSituationIds(snap),
          twistIds: challengeDeck.twists.map((twist) => twist.id),
        }),
      {
        idempotencyScopeKey: idemKey ? `phase:${idemKey}` : null,
        challengeDeck,
        assertSnapshot: (snap) => {
          const isHost = hostSession !== null && isRoomHost(snap, hostSession.userId)
          if (!isHost && !(player && mayStandIn(snap, player.playerId, action))) {
            throw new AppError(403, 'FORBIDDEN')
          }
        },
      },
    )
    if (
      committed.snapshot.phase === 'RESULTS' &&
      deps.onResultsReached &&
      !committed.deduplicated
    ) {
      const hostId = committed.snapshot.players.find(({ role }) => role === 'host')?.id ?? ''
      Promise.resolve(deps.onResultsReached(committed.snapshot, hostId)).catch(() => {
        // Non-blocking persistence: never stall gameplay on PG/PubSub transient failure
      })
    }
    return c.json(committed)
  })

  app.post('/api/rooms/:code/ready', async (c) => {
    const code = parseRoomCode(c.req.param('code'))
    // Strict Bearer header only on POST /ready (never leak player tokens in query string)
    const token = extractBearerToken(c.req.header('authorization'))
    const claims = await authenticatePlayer(token, code, deps)
    if (!claims) throw new AppError(401, 'UNAUTHORIZED')
    if (claims.role !== 'defendant') throw new AppError(403, 'FORBIDDEN')
    if (!readyLimiter.allow(`${code}:${claims.playerId}`)) {
      throw new AppError(429, 'RATE_LIMITED')
    }

    const idemKey = parseIdempotencyKey(c.req.header('x-idempotency-key'))
    const committed = await commitWithRetry(
      code,
      deps,
      (snap, now) => markDefendantReady(snap, claims.playerId, now),
      {
        idempotencyScopeKey: idemKey ? `ready:${claims.playerId}:${idemKey}` : null,
        deadlineGuard: { phase: 'PREP', playerId: claims.playerId, seat: claims.seat },
      },
    )
    return c.json(committed)
  })
}
