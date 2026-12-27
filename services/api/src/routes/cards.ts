import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  ChallengeOptionsResponse,
  ChallengePickRequest,
  ChallengePickResponse,
  DeckContent,
  type Locale,
  RoomCode,
  RoomSnapshot,
  SabotageCardEntry,
  type SSEEvent,
  TwistPickRequest,
  TwistPickResponse,
} from '@ep/contracts'
import type { Hono } from 'hono'
import type { RedisRoomStore } from '../adapters/pubsub.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import { roomTwistIds } from '../domain/situations.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import { AppError } from '../lib/errors.ts'

type CardRouteDeps = {
  store: RedisRoomStore
  roomTokenSecret: string
}

const IDEM_KEY_RE = /^[a-zA-Z0-9._:-]{1,32}$/
const SabotageRequest = SabotageCardEntry.omit({ id: true, thrownByPlayerId: true })

export function loadGameDecks(): Record<Locale, DeckContent> {
  const root = new URL('../../../../packages/scenarios/deck/', import.meta.url)
  const load = (locale: Locale) =>
    DeckContent.parse(
      JSON.parse(readFileSync(fileURLToPath(new URL(`${locale}.json`, root)), 'utf8')),
    )
  return { th: load('th'), en: load('en') }
}

export function challengeOptions(
  deck: DeckContent,
  roomCode: string,
  round: number,
  seat: number,
  limit: number,
) {
  const seed = `${roomCode}:${round}:${seat}`
  return deck.challenges
    .map((challenge) => ({
      challenge,
      hash: createHash('sha256').update(`${seed}:${challenge.id}`).digest('hex'),
    }))
    .sort((a, b) =>
      a.hash < b.hash
        ? -1
        : a.hash > b.hash
          ? 1
          : a.challenge.id < b.challenge.id
            ? -1
            : a.challenge.id > b.challenge.id
              ? 1
              : 0,
    )
    .slice(0, limit)
    .map((entry) => entry.challenge)
}

export function registerCardRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: CardRouteDeps,
): void {
  const decks = loadGameDecks()
  const sabotageLimiter = new SlidingWindowLimiter(60, 60_000)
  const challengeOptionsLimiter = new SlidingWindowLimiter(20, 60_000)
  const challengePickLimiter = new SlidingWindowLimiter(20, 60_000)
  const twistPickLimiter = new SlidingWindowLimiter(20, 60_000)

  app.post('/api/rooms/:code/sabotage', async (c) => {
    const parsedCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!parsedCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const roomCode = parsedCode.data
    const token = extractBearerToken(c.req.header('authorization'))
    const claims = token ? verifyPlayerToken(token, deps.roomTokenSecret) : null
    if (!claims || claims.roomCode !== roomCode) throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (!sabotageLimiter.allow(`${roomCode}:${claims.playerId}`)) {
      throw new AppError(429, 'RATE_LIMITED')
    }
    const idempotencyKey = c.req.header('x-idempotency-key')?.trim()
    if (!idempotencyKey || !IDEM_KEY_RE.test(idempotencyKey)) {
      throw new AppError(400, 'BAD_REQUEST')
    }
    let rawBody: unknown
    try {
      rawBody = await c.req.json()
    } catch {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const parsed = SabotageRequest.safeParse(rawBody)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const inSharedDeck = Object.values(decks).some(({ sabotage }) =>
      sabotage[parsed.data.kind].includes(parsed.data.word),
    )
    const inApprovedCustomDeck =
      !inSharedDeck &&
      typeof deps.store.hasApprovedCustomCard === 'function' &&
      (await deps.store.hasApprovedCustomCard(roomCode, parsed.data.kind, parsed.data.word))
    if (!inSharedDeck && !inApprovedCustomDeck) {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const result = await deps.store.throwSabotage({
      roomCode,
      playerId: claims.playerId,
      actorSeat: claims.seat,
      idempotencyKey,
      cardId: randomUUID(),
      ...parsed.data,
    })
    if (result.status === 'not_found') throw new AppError(404, 'ROOM_NOT_FOUND')
    if (result.status === 'forbidden') throw new AppError(403, 'FORBIDDEN')
    if (result.status === 'revoked') throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (result.status === 'idempotency_conflict') throw new AppError(409, 'BAD_REQUEST')
    if (result.status === 'bad_request') throw new AppError(400, 'BAD_REQUEST')
    if (result.status === 'invalid_phase') throw new AppError(409, 'INVALID_PHASE')
    if (result.status === 'quota_exceeded') throw new AppError(409, 'QUOTA_EXCEEDED')
    if (result.status === 'corrupt') throw new AppError(500, 'INTERNAL_ERROR')
    if (!result.snapshot || !result.event || result.event.type !== 'card.thrown') {
      throw new AppError(500, 'INTERNAL_ERROR')
    }
    return c.json({
      snapshot: result.snapshot,
      card: result.event.card,
      reassigned: result.event.reassigned,
    })
  })

  app.get('/api/rooms/:code/challenge/options', async (c) => {
    const parsedCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!parsedCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const roomCode = parsedCode.data
    const token = extractBearerToken(c.req.header('authorization'))
    const claims = token ? verifyPlayerToken(token, deps.roomTokenSecret) : null
    if (!claims || claims.roomCode !== roomCode) throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (claims.role !== 'defendant') throw new AppError(403, 'FORBIDDEN')
    if (!challengeOptionsLimiter.allow(`${roomCode}:${claims.playerId}`)) {
      throw new AppError(429, 'RATE_LIMITED')
    }
    if (await deps.store.isPlayerKicked(roomCode, claims.playerId)) {
      throw new AppError(401, 'INVALID_ROOM_TOKEN')
    }
    const snapshot = await deps.store.getSnapshot(roomCode)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
    const player = snapshot.players.find((candidate) => candidate.id === claims.playerId)
    if (!player?.connected || player.seat !== claims.seat) throw new AppError(403, 'FORBIDDEN')
    if (
      snapshot.phase !== 'CHALLENGE' ||
      snapshot.phaseEndsAt === null ||
      Date.now() >= snapshot.phaseEndsAt
    ) {
      throw new AppError(409, 'INVALID_PHASE')
    }
    const response = ChallengeOptionsResponse.parse({
      challengeRound: snapshot.challengeRound,
      phaseEndsAt: snapshot.phaseEndsAt,
      options: challengeOptions(
        decks[snapshot.locale],
        roomCode,
        snapshot.challengeRound,
        player.seat,
        snapshot.rules.limits.challengeChoices,
      ),
      selected:
        snapshot.challengeSelections.find((selection) => selection.seat === player.seat) ?? null,
    })
    return c.json(response)
  })

  app.post('/api/rooms/:code/challenge', async (c) => {
    const parsedCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!parsedCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const roomCode = parsedCode.data
    const token = extractBearerToken(c.req.header('authorization'))
    const claims = token ? verifyPlayerToken(token, deps.roomTokenSecret) : null
    if (!claims || claims.roomCode !== roomCode) throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (claims.role !== 'defendant') throw new AppError(403, 'FORBIDDEN')
    if (!challengePickLimiter.allow(`${roomCode}:${claims.playerId}`)) {
      throw new AppError(429, 'RATE_LIMITED')
    }
    if (await deps.store.isPlayerKicked(roomCode, claims.playerId)) {
      throw new AppError(401, 'INVALID_ROOM_TOKEN')
    }
    const key = c.req.header('x-idempotency-key')?.trim()
    if (!key || !IDEM_KEY_RE.test(key)) throw new AppError(400, 'BAD_REQUEST')
    let rawBody: unknown
    try {
      rawBody = await c.req.json()
    } catch {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const parsed = ChallengePickRequest.safeParse(rawBody)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')

    for (let attempt = 0; attempt < 3; attempt++) {
      const snapshot = await deps.store.getSnapshot(roomCode)
      if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
      const player = snapshot.players.find((candidate) => candidate.id === claims.playerId)
      if (!player?.connected || player.seat !== claims.seat) throw new AppError(403, 'FORBIDDEN')
      const existing = snapshot.challengeSelections.find(
        (selection) => selection.seat === player.seat,
      )
      if (existing) {
        if (existing.challengeId === parsed.data.challengeId) {
          return c.json(ChallengePickResponse.parse({ snapshot, selection: existing }))
        }
        throw new AppError(409, 'INVALID_PHASE')
      }
      if (
        snapshot.phase !== 'CHALLENGE' ||
        snapshot.phaseEndsAt === null ||
        Date.now() >= snapshot.phaseEndsAt
      ) {
        throw new AppError(409, 'INVALID_PHASE')
      }
      const options = challengeOptions(
        decks[snapshot.locale],
        roomCode,
        snapshot.challengeRound,
        player.seat,
        snapshot.rules.limits.challengeChoices,
      )
      if (!options.some((option) => option.id === parsed.data.challengeId)) {
        throw new AppError(400, 'BAD_REQUEST')
      }
      const nowMs = Date.now()
      const selection = {
        seat: player.seat,
        challengeId: parsed.data.challengeId,
        autoPicked: false,
      }
      const challengeSelections = [...snapshot.challengeSelections, selection]
      const everyonePicked = snapshot.players
        .filter(({ role, connected }) => role === 'defendant' && connected)
        .every(({ seat }) => challengeSelections.some((picked) => picked.seat === seat))
      const phaseEndsAt = everyonePicked ? nowMs : snapshot.phaseEndsAt
      const next = RoomSnapshot.parse({
        ...snapshot,
        seq: snapshot.seq + 1,
        serverNow: nowMs,
        phaseEndsAt,
        challengeSelections,
      })
      const event: SSEEvent = {
        type: 'challenge.picked',
        roomCode,
        seq: next.seq,
        serverNow: nowMs,
        ...selection,
      }
      const result = await deps.store.commitTransition(
        snapshot.seq,
        next,
        event,
        phaseEndsAt,
        `challenge:${player.id}:${snapshot.challengeRound}:${key}`,
        undefined,
        { phase: 'CHALLENGE', playerId: player.id, seat: player.seat },
      )
      if (result.status === 'ok') {
        return c.json(ChallengePickResponse.parse({ snapshot: result.snapshot, selection }))
      }
      if (result.status === 'not_found') throw new AppError(404, 'ROOM_NOT_FOUND')
      if (result.status === 'deadline_expired') throw new AppError(409, 'INVALID_PHASE')
      if (result.status === 'revoked') throw new AppError(401, 'INVALID_ROOM_TOKEN')
      if (result.status === 'forbidden') throw new AppError(403, 'FORBIDDEN')
      if (result.status === 'deduplicated') {
        const latest = await deps.store.getSnapshot(roomCode)
        const committed = latest?.challengeSelections.find((item) => item.seat === player.seat)
        if (latest && committed && committed.challengeId === parsed.data.challengeId)
          return c.json(ChallengePickResponse.parse({ snapshot: latest, selection: committed }))
        throw new AppError(409, 'INVALID_PHASE')
      }
    }
    throw new AppError(409, 'INVALID_PHASE')
  })

  app.post('/api/rooms/:code/twist-pick', async (c) => {
    const parsedCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!parsedCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const roomCode = parsedCode.data
    const token = extractBearerToken(c.req.header('authorization'))
    const claims = token ? verifyPlayerToken(token, deps.roomTokenSecret) : null
    if (!claims || claims.roomCode !== roomCode) throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (!twistPickLimiter.allow(`${roomCode}:${claims.playerId}`)) {
      throw new AppError(429, 'RATE_LIMITED')
    }
    if (await deps.store.isPlayerKicked(roomCode, claims.playerId)) {
      throw new AppError(401, 'INVALID_ROOM_TOKEN')
    }
    const key = c.req.header('x-idempotency-key')?.trim()
    if (!key || !IDEM_KEY_RE.test(key)) throw new AppError(400, 'BAD_REQUEST')
    let rawBody: unknown
    try {
      rawBody = await c.req.json()
    } catch {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const parsed = TwistPickRequest.safeParse(rawBody)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')

    for (let attempt = 0; attempt < 3; attempt++) {
      const snapshot = await deps.store.getSnapshot(roomCode)
      if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
      const player = snapshot.players.find((candidate) => candidate.id === claims.playerId)
      if (!player?.connected || player.seat !== claims.seat) throw new AppError(403, 'FORBIDDEN')
      if (
        snapshot.phase !== 'SABOTAGE' ||
        (snapshot.phaseEndsAt !== null && Date.now() >= snapshot.phaseEndsAt) ||
        !snapshot.rules.flow.includes('TWIST') ||
        snapshot.rules.limits.twistsPerRound < 1
      ) {
        throw new AppError(409, 'INVALID_PHASE')
      }
      const allowed = roomTwistIds(
        snapshot,
        decks[snapshot.locale].twists.map((item) => item.id),
      )
      if (!allowed.includes(parsed.data.twistId)) throw new AppError(400, 'BAD_REQUEST')

      const nowMs = Date.now()
      const next = RoomSnapshot.parse({
        ...snapshot,
        seq: snapshot.seq + 1,
        serverNow: nowMs,
        twistId: parsed.data.twistId,
      })
      const event: SSEEvent = {
        type: 'room.snapshot',
        roomCode,
        seq: next.seq,
        serverNow: nowMs,
        snapshot: next,
      }
      const result = await deps.store.commitTransition(
        snapshot.seq,
        next,
        event,
        snapshot.phaseEndsAt,
        `twist:${player.id}:${snapshot.sabotageRound}:${key}`,
      )
      if (result.status === 'ok') {
        return c.json(
          TwistPickResponse.parse({ snapshot: result.snapshot, twistId: parsed.data.twistId }),
        )
      }
      if (result.status === 'not_found') throw new AppError(404, 'ROOM_NOT_FOUND')
      if (result.status === 'deadline_expired') throw new AppError(409, 'INVALID_PHASE')
      if (result.status === 'revoked') throw new AppError(401, 'INVALID_ROOM_TOKEN')
      if (result.status === 'forbidden') throw new AppError(403, 'FORBIDDEN')
      if (result.status === 'deduplicated') {
        const latest = await deps.store.getSnapshot(roomCode)
        if (latest?.twistId) {
          return c.json(TwistPickResponse.parse({ snapshot: latest, twistId: latest.twistId }))
        }
        throw new AppError(409, 'INVALID_PHASE')
      }
    }
    throw new AppError(409, 'INVALID_PHASE')
  })
}
