import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import {
  CreateRoomRequest,
  type CustomEpisode,
  GameRules,
  JoinRoomRequest,
  JoinRoomResponse,
  type Locale,
  OWN_SCREEN_SPEAKERS,
  type PartyStory,
  type Player,
  ROOM_PEOPLE,
  RoomCode,
  type RoomDoor,
  type RoomSnapshot,
  SharedEpisode,
  type SSEEvent,
  STANDARD_SCORING,
  withRoomPacing,
  withRoomScoring,
} from '@ep/contracts'
import { catalogRoomEpisode } from '@ep/scenarios'
import type { Hono } from 'hono'
import type { UserDailyQuotaStore } from '../adapters/dailyQuotas.ts'
import type { OpenRoomIndex } from '../adapters/openRooms.ts'
import type { RedisRoomStore } from '../adapters/pubsub.ts'
import { COIN_COSTS, FREE_ROOMS_PER_DAY, type WalletStore } from '../domain/billing.ts'
import { prepareDisplayName } from '../domain/displayName.ts'
import { isFull, withFreedSeats } from '../domain/roomPeople.ts'
import { openStory, type StoryMaps } from '../domain/roomStory.ts'
import {
  extractBearerToken,
  generateRoomCode,
  signPlayerToken,
  verifyPlayerToken,
} from '../domain/roomToken.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import { AppError } from '../lib/errors.ts'
import type { HostSession } from './sse.ts'

export type RoomRouteDeps = {
  store: RedisRoomStore
  roomTokenSecret: string
  getHostSession: (req: Request) => Promise<HostSession | null>
  defaultRules?: GameRules
  maxPlayersPerRoom?: number
  openRooms?: OpenRoomIndex
  createRateLimitPerMin?: number
  joinRateLimitPerMin?: number
  findEpisode?: (shareSlug: string) => Promise<CustomEpisode | null>
  findStory?: (slug: string) => Promise<PartyStory | null>
  storyMaps?: StoryMaps
  walletStore?: WalletStore | undefined
  userQuotas?: UserDailyQuotaStore | undefined
}

const PLAYER_TOKEN_TTL_SEC = 4 * 60 * 60
const DEFAULT_MAX_PLAYERS = 64
const DEFAULT_CREATE_LIMIT_PER_MIN = 20
/** A full room shares one address on classroom Wi-Fi, and every reload joins again. */
const DEFAULT_JOIN_LIMIT_PER_MIN = DEFAULT_MAX_PLAYERS * 4
const CREATE_CODE_ATTEMPTS = 5
/** Each lost race means someone else got in, so a full room needs at most this many tries. */
const JOIN_CAS_ATTEMPTS = DEFAULT_MAX_PLAYERS
const JOIN_RETRY_SPREAD_MS = 25

let cachedRules: GameRules | null = null
let cachedOfficialStageIds: Set<string> | null = null

function loadDefaultRules(): GameRules {
  if (cachedRules) return cachedRules
  const rulesPath = new URL('../../../../packages/scenarios/rules.json', import.meta.url)
  cachedRules = GameRules.parse(JSON.parse(readFileSync(rulesPath, 'utf8')))
  return cachedRules
}

function loadOfficialStageIds(): Set<string> {
  if (cachedOfficialStageIds) return cachedOfficialStageIds
  const stagesDir = fileURLToPath(new URL('../../../../packages/scenarios/stages', import.meta.url))
  if (!existsSync(stagesDir)) {
    cachedOfficialStageIds = new Set(['classroom-r301'])
    return cachedOfficialStageIds
  }
  const ids = readdirSync(stagesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
  cachedOfficialStageIds = new Set(ids)
  return cachedOfficialStageIds
}

/** Together but apart, everybody speaks at once, so nobody sits through the others' turns. */
function paceOf(asked: CreateRoomRequest, rules: GameRules) {
  const isApart = asked.mode === 'online'
  return {
    flow: asked.flow ?? rules.flow,
    turnOrder: asked.turnOrder ?? (isApart ? 'together' : rules.turnOrder),
    ...(asked.format && { format: asked.format }),
    ...(isApart && {
      defendantsPerRound: Math.min(asked.maxPeople ?? OWN_SCREEN_SPEAKERS, OWN_SCREEN_SPEAKERS),
    }),
  }
}

function doorOf({ mode, maxPeople, isListed }: CreateRoomRequest): RoomDoor | undefined {
  if (mode !== 'online' && maxPeople === undefined && !isListed) return undefined
  const standard = mode === 'online' ? OWN_SCREEN_SPEAKERS : ROOM_PEOPLE.max
  return { maxPeople: maxPeople ?? standard, isListed: isListed ?? false, isLocked: false }
}

export function extractClientIp(req: Request): string {
  const realIp = req.headers.get('x-real-ip')?.trim()
  if (realIp) return realIp
  // Behind GCP HTTP(S) LB, client-supplied XFF values are prepended; the rightmost hop is LB-appended.
  const hops = (req.headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  return hops.at(-1) || 'local'
}

function parseRoomCodeParam(raw: string): string {
  const parsed = RoomCode.safeParse(raw.toUpperCase())
  if (!parsed.success) throw new AppError(404, 'ROOM_NOT_FOUND')
  return parsed.data
}

function allocateSeat(
  snapshot: RoomSnapshot,
  preferredRole: 'defendant' | 'jury',
  maxPlayers: number,
): { role: 'defendant' | 'jury'; seat: number } | null {
  if (snapshot.players.length >= maxPlayers) return null
  const takenSeats = new Set(snapshot.players.map((p) => p.seat))
  const maxDef = snapshot.rules.defendantsPerRound

  if (preferredRole === 'defendant') {
    for (let seat = 1; seat <= maxDef; seat++) {
      if (!takenSeats.has(seat)) return { role: 'defendant', seat }
    }
  }

  for (let seat = maxDef + 1; seat < maxPlayers; seat++) {
    if (!takenSeats.has(seat)) return { role: 'jury', seat }
  }
  return null
}

/** Block titles would give the plot away, and nobody in the room needs them. */
async function loadCreatedEpisode(deps: RoomRouteDeps, stageId: string, locale: Locale) {
  const written = catalogRoomEpisode(stageId, locale)
  const story = written ?? (await deps.findStory?.(stageId))
  if (story) {
    const { episode: customEpisode, directorNotes } = story
    return {
      customEpisode,
      directorNotes,
      map: written ? null : await deps.storyMaps?.find(stageId),
    }
  }
  const episode = await deps.findEpisode?.(stageId)
  const shared = SharedEpisode.safeParse(episode)
  if (!episode || !shared.success) throw new AppError(400, 'BAD_REQUEST')
  return {
    customEpisode: { ...shared.data, text: { ...shared.data.text, blockTitles: {} } },
    directorNotes: episode.hiddenLore,
  }
}

function buildInitialSnapshot(params: {
  code: string
  customEpisode?: SharedEpisode
  stageId: string
  locale: 'th' | 'en'
  mode: 'party' | 'solo' | 'online'
  hostUserId: string
  rules: GameRules
  door: RoomDoor | undefined
  nowMs: number
}): RoomSnapshot {
  return {
    code: params.code,
    mode: params.mode,
    locale: params.locale,
    stageId: params.stageId,
    ...(params.customEpisode && { customEpisode: params.customEpisode }),
    ...(params.door && { door: params.door }),
    phase: 'LOBBY',
    seq: 1,
    serverNow: params.nowMs,
    phaseEndsAt: null,
    players: [
      {
        id: params.hostUserId,
        seat: 0,
        role: 'host',
        displayName: 'Host',
        connected: true,
      },
    ],
    activeDefendantSeat: null,
    readyPlayerIds: [],
    sabotageRound: 0,
    challengeRound: 0,
    challengeSelections: [],
    recordingSeats: [],
    believabilityPole: 0,
    sabotageCards: [],
    scores: [],
    episodeRun: null,
    rules: params.rules,
  }
}

export function registerRoomRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: RoomRouteDeps,
): void {
  const rules = deps.defaultRules ?? loadDefaultRules()
  const maxPlayers = Math.min(64, Math.max(2, deps.maxPlayersPerRoom ?? DEFAULT_MAX_PLAYERS))
  const createLimiter = new SlidingWindowLimiter(
    deps.createRateLimitPerMin ?? DEFAULT_CREATE_LIMIT_PER_MIN,
    60_000,
  )
  const lookupLimiter = new SlidingWindowLimiter(
    deps.joinRateLimitPerMin ?? DEFAULT_JOIN_LIMIT_PER_MIN,
    60_000,
  )
  const joinLimiter = new SlidingWindowLimiter(
    deps.joinRateLimitPerMin ?? DEFAULT_JOIN_LIMIT_PER_MIN,
    60_000,
  )

  app.post('/api/rooms', async (c) => {
    const ip = extractClientIp(c.req.raw)
    if (!createLimiter.allow(ip)) throw new AppError(429, 'RATE_LIMITED')

    const hostSession = await deps.getHostSession(c.req.raw)
    if (!hostSession) throw new AppError(401, 'UNAUTHORIZED')

    let rawBody: unknown
    try {
      rawBody = await c.req.json()
    } catch {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const parsed = CreateRoomRequest.safeParse(rawBody)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')

    if (deps.walletStore && deps.userQuotas) {
      const wallet = await deps.walletStore.getOrInitWallet(hostSession.userId)
      const hasUnlimitedPass = wallet.passActiveUntil !== null || wallet.creatorActiveUntil !== null
      if (!hasUnlimitedPass) {
        const freeSlot = await deps.userQuotas.consumeFreeSlot(
          hostSession.userId,
          'host_room',
          FREE_ROOMS_PER_DAY,
        )
        if (!freeSlot) {
          const clientKey = c.req.header('x-idempotency-key')?.trim()
          const spend = await deps.walletStore.spendCoins({
            userId: hostSession.userId,
            amount: COIN_COSTS.partyRoom,
            reason: 'party_room',
            idempotencyKey: clientKey
              ? `room:${hostSession.userId}:${clientKey}`
              : `room:${hostSession.userId}:${randomUUID()}`,
            refId: parsed.data.stageId,
          })
          if (!spend.ok) {
            return c.json(
              {
                error: 'QUOTA_EXCEEDED',
                requiredCoins: COIN_COSTS.partyRoom,
                freeDailyLimit: FREE_ROOMS_PER_DAY,
                wallet: spend.wallet,
              },
              402,
            )
          }
        }
      }
    }

    const created = loadOfficialStageIds().has(parsed.data.stageId)
      ? null
      : await loadCreatedEpisode(deps, parsed.data.stageId, parsed.data.locale)

    const baseRules = withRoomScoring(rules, parsed.data.scoring ?? STANDARD_SCORING)
    const pacedRules = parsed.data.pacing
      ? withRoomPacing(baseRules, parsed.data.pacing)
      : baseRules
    const door = doorOf(parsed.data)
    const nowMs = Date.now()
    for (let attempt = 0; attempt < CREATE_CODE_ATTEMPTS; attempt++) {
      const code = generateRoomCode()
      const room = buildInitialSnapshot({
        code,
        stageId: parsed.data.stageId,
        customEpisode: created?.customEpisode,
        locale: parsed.data.locale,
        mode: parsed.data.mode,
        hostUserId: hostSession.userId,
        rules: {
          ...pacedRules,
          ...paceOf(parsed.data, rules),
        },
        door,
        nowMs,
      })
      const snapshot =
        created?.map && deps.storyMaps
          ? await openStory(room, created.map, deps.storyMaps.speak)
          : room
      if (await deps.store.createRoom(snapshot, created?.directorNotes)) {
        if (door?.isListed) await deps.openRooms?.setListed(code, true)
        await deps.openRooms?.sayHere(code, hostSession.userId)
        return c.json({ roomCode: code, snapshot }, 201)
      }
    }
    throw new AppError(500, 'INTERNAL_ERROR')
  })

  app.get('/api/rooms/:code', async (c) => {
    if (!lookupLimiter.allow(extractClientIp(c.req.raw))) throw new AppError(429, 'RATE_LIMITED')
    const snapshot = await deps.store.getSnapshot(parseRoomCodeParam(c.req.param('code')))
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
    if (snapshot.phase === 'CLOSED') throw new AppError(409, 'INVALID_PHASE')
    return c.body(null, 204)
  })

  app.post('/api/rooms/:code/join', async (c) => {
    const ip = extractClientIp(c.req.raw)
    if (!joinLimiter.allow(ip)) throw new AppError(429, 'RATE_LIMITED')

    const code = parseRoomCodeParam(c.req.param('code'))
    const bearer = extractBearerToken(c.req.header('authorization'))

    if (bearer) {
      const claims = verifyPlayerToken(bearer, deps.roomTokenSecret)
      if (!claims || claims.roomCode !== code) {
        throw new AppError(401, 'INVALID_ROOM_TOKEN')
      }
      if (await deps.store.isPlayerKicked(code, claims.playerId)) {
        throw new AppError(403, 'ROOM_KICKED')
      }
      await deps.openRooms?.sayHere(code, claims.playerId)

      for (let attempt = 0; attempt < JOIN_CAS_ATTEMPTS; attempt++) {
        const snapshot = await deps.store.getSnapshot(code)
        if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
        if (snapshot.phase === 'CLOSED') throw new AppError(409, 'INVALID_PHASE')

        const existing = snapshot.players.find((p) => p.id === claims.playerId)
        if (!existing) throw new AppError(401, 'INVALID_ROOM_TOKEN')

        const nowMs = Date.now()
        const reconnectedPlayer: Player = { ...existing, connected: true }
        const nextSnapshot: RoomSnapshot = {
          ...snapshot,
          seq: snapshot.seq + 1,
          serverNow: nowMs,
          players: snapshot.players.map((p) =>
            p.id === reconnectedPlayer.id ? reconnectedPlayer : p,
          ),
        }
        const event: SSEEvent = {
          type: 'player.joined',
          roomCode: code,
          seq: nextSnapshot.seq,
          serverNow: nowMs,
          player: reconnectedPlayer,
        }
        const committed = await deps.store.commitTransition(
          snapshot.seq,
          nextSnapshot,
          event,
          snapshot.phaseEndsAt,
        )
        if (committed.status === 'ok') {
          const refreshedToken = signPlayerToken(
            {
              roomCode: code,
              playerId: reconnectedPlayer.id,
              seat: reconnectedPlayer.seat,
              role: reconnectedPlayer.role,
              exp: Math.floor(nowMs / 1000) + PLAYER_TOKEN_TTL_SEC,
            },
            deps.roomTokenSecret,
          )
          const res = JoinRoomResponse.parse({
            roomCode: code,
            player: reconnectedPlayer,
            playerToken: refreshedToken,
            snapshot: committed.snapshot,
          })
          return c.json(res, 200)
        }
        if (committed.status === 'not_found') throw new AppError(404, 'ROOM_NOT_FOUND')
        await sleep(Math.random() * JOIN_RETRY_SPREAD_MS)
      }
      throw new AppError(429, 'RATE_LIMITED')
    }

    let rawBody: unknown
    try {
      rawBody = await c.req.json()
    } catch {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const parsed = JoinRoomRequest.safeParse(rawBody)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const { deviceId } = parsed.data
    if (deviceId && (await deps.store.isPlayerKicked(code, deviceId))) {
      throw new AppError(403, 'ROOM_KICKED')
    }

    for (let attempt = 0; attempt < JOIN_CAS_ATTEMPTS; attempt++) {
      const saved = await deps.store.getSnapshot(code)
      if (!saved) throw new AppError(404, 'ROOM_NOT_FOUND')
      if (saved.phase === 'CLOSED') throw new AppError(409, 'INVALID_PHASE')
      if (saved.door?.isLocked) throw new AppError(403, 'ROOM_LOCKED')
      if (isFull(saved)) throw new AppError(409, 'ROOM_FULL')
      const snapshot = withFreedSeats(saved)

      const nameRes = prepareDisplayName(
        parsed.data.displayName,
        snapshot.players.map((p) => p.displayName),
      )
      if (!nameRes.ok) throw new AppError(400, nameRes.code)

      // Mid-game joiners can only spectate/sabotage as jury, never inject a defendant mid-round
      const effectiveRole = snapshot.phase === 'LOBBY' ? parsed.data.preferredRole : 'jury'
      const allocation = allocateSeat(snapshot, effectiveRole, maxPlayers)
      if (!allocation) throw new AppError(409, 'ROOM_FULL')

      const nowMs = Date.now()
      const player: Player = {
        id: `p_${randomBytes(8).toString('hex')}`,
        seat: allocation.seat,
        role: allocation.role,
        displayName: nameRes.displayName,
        connected: true,
        ...(parsed.data.avatarId ? { avatarId: parsed.data.avatarId } : {}),
        wantsStage: parsed.data.preferredRole === 'defendant',
      }
      if (deviceId) await deps.store.rememberDevice(code, player.id, deviceId)
      await deps.openRooms?.sayHere(code, player.id)
      const nextSnapshot: RoomSnapshot = {
        ...snapshot,
        seq: snapshot.seq + 1,
        serverNow: nowMs,
        players: [...snapshot.players, player],
      }
      const event: SSEEvent = {
        type: 'player.joined',
        roomCode: code,
        seq: nextSnapshot.seq,
        serverNow: nowMs,
        player,
      }
      const committed = await deps.store.commitTransition(
        snapshot.seq,
        nextSnapshot,
        event,
        snapshot.phaseEndsAt,
      )
      if (committed.status === 'ok') {
        const playerToken = signPlayerToken(
          {
            roomCode: code,
            playerId: player.id,
            seat: player.seat,
            role: player.role,
            exp: Math.floor(nowMs / 1000) + PLAYER_TOKEN_TTL_SEC,
          },
          deps.roomTokenSecret,
        )
        const res = JoinRoomResponse.parse({
          roomCode: code,
          player,
          playerToken,
          snapshot: committed.snapshot,
        })
        return c.json(res, 201)
      }
      if (committed.status === 'not_found') throw new AppError(404, 'ROOM_NOT_FOUND')
      await sleep(Math.random() * JOIN_RETRY_SPREAD_MS)
    }
    throw new AppError(429, 'RATE_LIMITED')
  })
}
