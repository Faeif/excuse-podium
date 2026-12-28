import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import {
  DRAFT_VERSION,
  findStoryProblems,
  GUEST_STORIES,
  ListenRequest,
  Locale,
  Slug,
  SoloAsideReply,
  SoloAsideRequest,
  SoloChatReply,
  SoloChatRequest,
  SoloGroupReply,
  SoloGroupRequest,
  SoloMicRequest,
  type SoloState,
  SoloTurnRequest,
  SoloTurnResponse,
  StoryProgress,
  startStory,
  storyAround,
  TryExcuseRequest,
} from '@ep/contracts'
import {
  copyWrittenStory,
  createdSoloStory,
  getSoloStory,
  loadSoloRules,
  loadStoryVoices,
  type SoloStory,
} from '@ep/scenarios'
import type { Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { DAILY_CAP_LIMITS, type DailyCaps, localDailyCaps } from '../adapters/dailyCaps.ts'
import type { UserDailyQuotaStore } from '../adapters/dailyQuotas.ts'
import {
  enforceLimit,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
} from '../adapters/distributedLimits.ts'
import { createFileStore } from '../adapters/fileStore.ts'
import type { StoryProgressStore } from '../adapters/storyProgress.ts'
import { COIN_COSTS, FREE_SOLO_AI_TURNS_PER_DAY, type WalletStore } from '../domain/billing.ts'
import { type ClientIpOptions, extractClientIp } from '../domain/clientIp.ts'
import { whisperTo } from '../domain/soloAside.ts'
import { answerText } from '../domain/soloChat.ts'
import { gossip } from '../domain/soloGroup.ts'
import { askListener, questionAt } from '../domain/soloJudge.ts'
import { pastFor, withPast } from '../domain/soloPast.ts'
import { type Ask, type CameFrom, InvalidSoloMoveError, playSoloTurn } from '../domain/soloPlay.ts'
import {
  keepWholeLine,
  readSpokenLine,
  SPEAK_TIMEOUT_MS,
  type Speakers,
  speakLine,
  spokenLineFile,
  thinkAloud,
  voiceBeats,
  writtenLines,
} from '../domain/soloVoice.ts'
import { checkSafeText } from '../domain/textSafety.ts'
import { mintSonioxTempKey } from '../domain/voice.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import type { Logger } from '../lib/logger.ts'
import type { CreatedStorySource } from './createdStories.ts'

const MAX_BODY_BYTES = 48 * 1024
const MAX_TRY_BYTES = 1_000_000
const MINUTE_MS = 60_000
/** These cap what one player, and everyone together, can spend. */
const AI_REPLIES_PER_VISITOR = 20
const AI_REPLIES_IN_TOTAL = 200
const MIC_STARTS_PER_VISITOR = 20
const SPOKEN_LINES_PER_VISITOR = 60
/** Opening a story over and over must not fill the count of plays. */
const COUNTED_PLAYS_PER_VISITOR = 20
/** Time to connect and to hear the last words, on top of the speaking time. */
const MIC_SPARE_SECONDS = 5
const PREVIEW_TOKEN_TTL_SECONDS = 60 * 60

const PreviewTokenClaims = z
  .object({
    storyId: Slug,
    firstNodeId: z.string().min(1).max(120),
    exp: z.number().int().positive(),
  })
  .strict()

function signPreviewToken(claims: z.infer<typeof PreviewTokenClaims>, secret: string): string {
  const payload = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url')
  const sig = createHmac('sha256', secret).update(`preview:${payload}`).digest('base64url')
  return `${payload}.${sig}`
}

function verifyPreviewToken(
  token: string,
  secret: string,
  nowSec = Math.floor(Date.now() / 1000),
): z.infer<typeof PreviewTokenClaims> | null {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [payload, sig] = parts
  if (!payload || !sig) return null
  const expected = createHmac('sha256', secret).update(`preview:${payload}`).digest('base64url')
  const a = Buffer.from(sig, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const parsed = PreviewTokenClaims.safeParse(
      JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')),
    )
    if (!parsed.success || parsed.data.exp <= nowSec) return null
    return parsed.data
  } catch {
    return null
  }
}

type Next = SoloTurnResponse['next']
type StartMove = Extract<SoloTurnRequest['move'], { kind: 'start' }>
type SoloContext = Context<{ Variables: { requestId: string } }, '/api/solo/:id'>
type OutsideAi = Parameters<typeof answerText>[1]

/** What the listener mumbles over the answer that is wanted now. */
function thinkingOf({ state }: SoloTurnResponse, story: SoloStory, speakers: Speakers) {
  const listener = questionAt(story.nodes.find(({ id }) => id === state.nodeId))?.say?.to
  return listener && thinkAloud(speakers, listener, state.talk?.said.length ?? 0)
}

/** A different question every time, as far as the story has them. */
function askBefore({ oldLies = [] }: SoloStory) {
  const lie = oldLies[Math.floor(Math.random() * oldLies.length)]
  if (!lie) return undefined
  const { id: _, ...asked } = lie
  return asked
}

function withExtras(
  next: Next,
  extras: {
    canRemix: boolean
    thinking?: string | undefined
    leadsTo?: Extract<Next, { kind: 'ending' }>['leadsTo']
  },
): Next {
  const { canRemix, thinking, leadsTo } = extras
  if (next.kind === 'ending')
    return { ...next, ...(canRemix && { canRemix }), ...(leadsTo && { leadsTo }) }
  return next.say && thinking ? { ...next, say: { ...next.say, thinking } } : next
}

interface SoloRouteDeps {
  env: ApiEnv
  logger?: Pick<Logger, 'warn'>
  fetchFn?: typeof fetch
  created?: CreatedStorySource | undefined
  progress?: StoryProgressStore | undefined
  getUserId?: ((req: Request) => Promise<string | null>) | undefined
  dailyCaps?: DailyCaps | undefined
  walletStore?: WalletStore | undefined
  userQuotas?: UserDailyQuotaStore | undefined
  rateLimiter?: RateLimiterStore | undefined
  ipOptions?: ClientIpOptions | undefined
  onActivePlay?: ((userId: string) => void) | undefined
}

/** Stateless: the player's device keeps the position, so a turn can be repeated safely. */
export function registerSoloRoutes(
  app: Hono<{ Variables: { requestId: string } }>,
  {
    env,
    logger,
    fetchFn,
    created,
    getUserId,
    progress,
    dailyCaps,
    walletStore,
    userQuotas,
    rateLimiter: providedLimiter,
    ipOptions,
    onActivePlay,
  }: SoloRouteDeps,
): void {
  const rateLimiter = providedLimiter ?? new InMemoryRateLimiterStore()
  const caps = dailyCaps ?? localDailyCaps(DAILY_CAP_LIMITS)
  /** The host never tells us when a player hangs up, so their next line is what stops the last. */
  const speakingTo = new Map<string, AbortController>()
  const takeOver = (listener: string) => {
    const mine = new AbortController()
    speakingTo.get(listener)?.abort()
    speakingTo.set(listener, mine)
    setTimeout(() => {
      if (speakingTo.get(listener) === mine) speakingTo.delete(listener)
    }, SPEAK_TIMEOUT_MS).unref()
    return mine.signal
  }
  const voiceStore = env.STORY_VOICE_BUCKET
    ? createFileStore(env.STORY_VOICE_BUCKET, fetchFn)
    : undefined
  /** Coalesces concurrent misses for the same scripted line so a classroom does not hammer TTS. */
  const inFlightVoices = new Map<string, Promise<Uint8Array<ArrayBuffer> | null>>()
  const voiceKey = env.VOICE_MODE === 'soniox' ? env.SONIOX_API_KEY : undefined
  const limitTo = (maxSize: number) =>
    bodyLimit({
      maxSize,
      onError: () => {
        throw new AppError(400, 'BAD_REQUEST')
      },
    })
  const limitBody = limitTo(MAX_BODY_BYTES)

  /** A player-made story is played in the language it was written in. */
  async function findStory(req: Request, rawId: unknown, asked: Locale, version?: number) {
    const id = Slug.safeParse(rawId)
    const written = id.success ? getSoloStory(id.data, asked) : null
    if (written) return { story: written, locale: asked, canRemix: true, voices: [] }
    const made = id.success ? await created?.find(req, id.data, version) : null
    if (!made) throw new AppError(404, 'NOT_FOUND')
    const { locale } = made.story
    const { version: current, story, voices } = made
    const canRemix = story.remix && current !== DRAFT_VERSION
    return { story: createdSoloStory(story), locale, version: current, canRemix, voices }
  }

  /** A part opens once the one before it is finished, unless nobody can play that one any more. */
  async function cameFrom(
    req: Request,
    { follows }: SoloStory,
    move: StartMove,
  ): Promise<CameFrom | undefined> {
    if (move.draft) return move.after ? { ending: `e-${move.after}`, title: '' } : undefined
    const user = follows && progress && (await getUserId?.(req))
    if (!user) return undefined
    const last = await progress.last(user, follows.story)
    if (last) return last
    const isThere = await findStory(req, follows.story, 'th').catch(() => null)
    if (isThere) throw new AppError(403, 'PART_LOCKED')
    return undefined
  }

  /** Remembered with the account, so the next part opens on any device. */
  async function rememberEnding(
    req: Request,
    story: string,
    { title, state, next }: SoloTurnResponse,
  ) {
    const user = next.kind === 'ending' && (await getUserId?.(req))
    if (next.kind !== 'ending' || !user || !progress) return
    const { memory, told = state.before } = state
    await progress.finish(user, story, {
      ending: next.id,
      title: next.title,
      told,
      memory,
      keepsake: next.keepsake,
      tone: next.tone,
      storyTitle: title,
    })
  }

  const speakersOf = (
    cast: Speakers['cast'],
    locale: Locale,
    cloned: readonly string[],
  ): Speakers => ({
    cast,
    voices: loadStoryVoices(),
    cloned,
    locale,
    secret: env.ROOM_TOKEN_SECRET,
  })

  /** Who is playing: an account, or for the stories anybody may try, an address. */
  async function playerOf(req: Request, id: string | undefined): Promise<string> {
    const user = await getUserId?.(req)
    if (user) return user
    if (id && GUEST_STORIES.includes(id)) return extractClientIp(req, ipOptions)
    throw new AppError(401, 'UNAUTHORIZED')
  }

  const listenerFor =
    (
      player: string,
      requestId: string,
      story: SoloStory,
      locale: Locale,
      past?: readonly string[],
      isAuthenticated = false,
    ): Ask =>
    async (heard) => {
      const visitor = await rateLimiter.consume(
        'solo-ai',
        player,
        AI_REPLIES_PER_VISITOR,
        MINUTE_MS,
      )
      if (!visitor.allowed) return null
      const total = await rateLimiter.consume(
        'solo-ai-total',
        'all',
        AI_REPLIES_IN_TOTAL,
        MINUTE_MS,
      )
      if (!total.allowed) return null
      if (isAuthenticated && walletStore && userQuotas) {
        const wallet = await walletStore.getOrInitWallet(player)
        const hasUnlimitedPass =
          wallet.passActiveUntil !== null || wallet.creatorActiveUntil !== null
        if (!hasUnlimitedPass) {
          const freeSlot = await userQuotas.consumeFreeSlot(
            player,
            'solo_ai',
            FREE_SOLO_AI_TURNS_PER_DAY,
          )
          if (!freeSlot) {
            const spend = await walletStore.spendCoins({
              userId: player,
              amount: COIN_COSTS.soloAi,
              reason: 'solo_ai',
              idempotencyKey: `solo_ai:${player}:${requestId}`,
              refId: story.id,
            })
            if (!spend.ok) return null
          }
        }
      }
      const onFailure = (reason: string) => logger?.warn({ requestId, reason }, 'solo_reply_failed')
      return askListener({ ...heard, story, locale, past }, { env, fetchFn, onFailure })
    }

  app.post('/api/my-stories/try', limitTo(MAX_TRY_BYTES), async (c) => {
    const player = await playerOf(c.req.raw, undefined)
    const request = TryExcuseRequest.safeParse(await c.req.json().catch(() => null))
    if (!request.success) throw new AppError(400, 'BAD_REQUEST')
    const { story: whole, scene, text } = request.data
    const alone = storyAround(whole, scene)
    if (!alone || findStoryProblems(alone).length > 0) throw new AppError(422, 'BAD_REQUEST')
    const story = createdSoloStory(alone)
    const { bonds } = startStory(story)
    const state = { nodeId: `q-${scene}`, bonds: { ...bonds }, clues: [], flags: [], usedWords: [] }
    const ask = listenerFor(player, c.get('requestId'), story, whole.locale)
    const move = { kind: 'say' as const, state, text }
    return c.json(SoloTurnResponse.parse(await playSoloTurn(story, move, loadSoloRules(), ask)))
  })

  /** Holds every secret of the story, so it is only for someone about to write their own. */
  app.get('/api/solo/:id/copy', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    const id = Slug.safeParse(c.req.param('id'))
    const locale = Locale.catch('th').parse(c.req.query('locale'))
    const copy = id.success
      ? (copyWrittenStory(id.data, locale) ?? (await created?.copy(user, id.data)))
      : null
    if (!copy) throw new AppError(404, 'NOT_FOUND')
    return c.json(copy)
  })

  app.get('/api/solo-progress', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    return c.json(StoryProgress.parse((await progress?.all(user)) ?? { stories: [] }))
  })

  app.post('/api/solo/:id', limitBody, async (c) => {
    const storyId = c.req.param('id')
    const user = await getUserId?.(c.req.raw)
    if (user) onActivePlay?.(user)
    const isFullGuest = GUEST_STORIES.includes(storyId)
    const isGuestPreview = !user && !isFullGuest
    const player = user ?? extractClientIp(c.req.raw, ipOptions)
    const turn = SoloTurnRequest.safeParse(await c.req.json().catch(() => null))
    if (!turn.success) throw new AppError(400, 'BAD_REQUEST')
    const { locale: asked, move } = turn.data
    const wanted =
      move.kind !== 'start' ? move.state.version : move.draft ? DRAFT_VERSION : undefined
    if (isGuestPreview) {
      if (wanted === DRAFT_VERSION) throw new AppError(401, 'UNAUTHORIZED')
      if (move.kind !== 'start') {
        const token = move.state.previewToken
        const claims = token ? verifyPreviewToken(token, env.ROOM_TOKEN_SECRET) : null
        if (!claims || claims.storyId !== storyId || claims.firstNodeId !== move.state.nodeId) {
          throw new AppError(401, 'UNAUTHORIZED')
        }
      }
    }
    const { req } = c
    const { story, locale, version, canRemix, voices } = await findStory(
      req.raw,
      storyId,
      asked,
      wanted,
    )
    if (isGuestPreview && story.follows) throw new AppError(401, 'UNAUTHORIZED')
    try {
      const past = pastFor(story, move)
      const ask = listenerFor(player, c.get('requestId'), story, locale, past, Boolean(user))
      const came = move.kind === 'start' ? await cameFrom(req.raw, story, move) : undefined
      const played = withPast(await playSoloTurn(story, move, loadSoloRules(), ask, came), past)
      const isDraft = version === DRAFT_VERSION
      if (isDraft && played.next.kind === 'ending') {
        await created?.finishDraft(req.raw, storyId)
      }
      if (!isDraft) await rememberEnding(req.raw, storyId, played)
      // A draft still changes, so its lines are not worth keeping.
      const kept = isDraft ? new Set<string>() : writtenLines(story)
      const speakers = speakersOf(story.cast, locale, voices)
      const beats = voiceKey ? voiceBeats(played.beats, speakers, kept) : played.beats
      const thinking = voiceKey && thinkingOf(played, story, speakers)
      const isStart = move.kind === 'start'
      const playAllowed =
        !isStart ||
        (await rateLimiter.consume('solo-play', player, COUNTED_PLAYS_PER_VISITOR, MINUTE_MS))
          .allowed
      const isCounted = !isDraft && created && playAllowed
      const play = isStart ? randomUUID() : move.state.play
      if (isCounted && play) {
        const turn = { play, slug: storyId, version, isStart, at: played.state.nodeId }
        await created.recordTurn({ ...turn, next: played.next }).catch((error: unknown) => {
          const reason = error instanceof Error ? error.message : 'unknown'
          logger?.warn({ requestId: c.get('requestId'), reason }, 'play_not_counted')
        })
      }
      const previewToken =
        isGuestPreview && isStart && played.next.kind === 'answer'
          ? signPreviewToken(
              {
                storyId,
                firstNodeId: played.state.nodeId,
                exp: Math.floor(Date.now() / 1000) + PREVIEW_TOKEN_TTL_SECONDS,
              },
              env.ROOM_TOKEN_SECRET,
            )
          : undefined
      const preview = isGuestPreview
        ? isStart && played.next.kind === 'answer'
          ? { remaining: 1 }
          : { remaining: 0, requiresSignIn: true }
        : undefined
      const state = {
        ...played.state,
        ...(past && { past }),
        ...(version !== undefined && { version }),
        ...(isCounted && play && { play }),
        ...(previewToken && { previewToken }),
      }
      const isOver = played.next.kind === 'ending' && !isDraft && version !== undefined
      const leadsTo = isOver ? await created?.nextPart(storyId) : undefined
      const next = withExtras(played.next, { canRemix, thinking, leadsTo })
      const askedBefore = isStart && !came?.told && askBefore(story)
      return c.json(
        SoloTurnResponse.parse({
          ...played,
          ...(askedBefore && { asked: askedBefore }),
          ...(preview && { preview }),
          state,
          beats,
          next,
        }),
      )
    } catch (error) {
      if (error instanceof InvalidSoloMoveError) throw new AppError(409, 'INVALID_PHASE')
      throw error
    }
  })

  /** Everything the cast does outside of a turn: one AI reply each, from the same allowance. */
  async function talkOutside<T extends { locale: Locale; state: SoloState }, R>(
    c: SoloContext,
    schema: z.ZodType<T>,
    answer: (asked: T & { story: SoloStory }, ai: OutsideAi, voices: string[]) => Promise<R>,
  ): Promise<R> {
    const id = c.req.param('id')
    const player = await playerOf(c.req.raw, id)
    const asked = schema.safeParse(await c.req.json().catch(() => null))
    if (!asked.success) throw new AppError(400, 'BAD_REQUEST')
    const { locale: wanted, state } = asked.data
    const { story, locale, voices } = await findStory(c.req.raw, id, wanted, state.version)
    await enforceLimit(rateLimiter, 'solo-ai', player, AI_REPLIES_PER_VISITOR, MINUTE_MS)
    await enforceLimit(rateLimiter, 'solo-ai-total', 'all', AI_REPLIES_IN_TOTAL, MINUTE_MS)
    const onFailure = (reason: string) =>
      logger?.warn({ requestId: c.get('requestId'), reason }, 'solo_chat_failed')
    try {
      return await answer({ ...asked.data, story, locale }, { env, fetchFn, onFailure }, voices)
    } catch (error) {
      if (error instanceof InvalidSoloMoveError) throw new AppError(409, 'INVALID_PHASE')
      throw error
    }
  }

  app.post('/api/solo/:id/chat', limitBody, async (c) =>
    c.json(SoloChatReply.parse(await talkOutside(c, SoloChatRequest, answerText))),
  )

  app.post('/api/solo/:id/group', limitBody, async (c) =>
    c.json(SoloGroupReply.parse(await talkOutside(c, SoloGroupRequest, gossip))),
  )

  app.post('/api/solo/:id/aside', limitBody, async (c) => {
    const reply = await talkOutside(c, SoloAsideRequest, async (asked, ai, voices) => {
      const whispered = await whisperTo(asked, ai)
      if (!whispered) return {}
      const beat = {
        who: asked.to,
        say: whispered.say,
        stage: { voice: { tone: 'whisper' as const } },
        place: { name: '', backdrop: '' },
      }
      const speakers = speakersOf(asked.story.cast, asked.locale, voices)
      const [spoken] = voiceKey ? voiceBeats([beat], speakers, new Set()) : []
      return { ...whispered, ...(spoken?.voice && { voice: spoken.voice }) }
    })
    return c.json(SoloAsideReply.parse(reply))
  })

  app.post('/api/solo/:id/mic', limitBody, async (c) => {
    const player = await playerOf(c.req.raw, c.req.param('id'))
    const request = SoloMicRequest.safeParse(await c.req.json().catch(() => null))
    if (!request.success) throw new AppError(400, 'BAD_REQUEST')
    const { locale: asked, version } = request.data
    const { story, locale } = await findStory(c.req.raw, c.req.param('id'), asked, version)
    await enforceLimit(rateLimiter, 'solo-mic', player, MIC_STARTS_PER_VISITOR, MINUTE_MS)
    if (!(await caps.allow('mic'))) {
      throw new AppError(429, 'RATE_LIMITED', undefined, { 'Retry-After': '60' })
    }
    const { speakSeconds, pauseMs } = loadSoloRules()
    const { tempApiKey, sttConfig } = await mintSonioxTempKey({
      voiceMode: env.VOICE_MODE,
      sonioxApiKey: env.SONIOX_API_KEY,
      roomCode: 'solo',
      playerId: c.get('requestId'),
      seat: 0,
      languageHints: [locale],
      contextTerms: [
        ...story.words.must,
        ...story.words.banned,
        ...story.cast.map(({ name }) => name),
      ],
      enableSpeakerDiarization: true,
      maxSessionSeconds: speakSeconds + MIC_SPARE_SECONDS,
      fetchFn,
    })
    return c.json({ tempApiKey, sttConfig, speakSeconds, pauseMs })
  })

  /** Lets somebody hear a voice, or a line the way they directed it, before players do. */
  app.post('/api/my-stories/listen', limitBody, async (c) => {
    if (!(await getUserId?.(c.req.raw))) throw new AppError(401, 'UNAUTHORIZED')
    const request = ListenRequest.safeParse(await c.req.json().catch(() => null))
    if (!request.success) throw new AppError(400, 'BAD_REQUEST')
    const { locale, say, who, pose, voice } = request.data
    if (checkSafeText(say)) throw new AppError(422, 'CONTENT_REFUSED')
    const cast = who ? [{ id: 'speaker', ...who }] : []
    const speakers = speakersOf(cast, locale, (await created?.voicesOf(c.req.raw, cast)) ?? [])
    const place = { name: '', backdrop: '' }
    const beat = { ...(who && { who: 'speaker' }), say, pose, stage: { voice }, place }
    const [spoken] = voiceKey ? voiceBeats([beat], speakers, new Set()) : []
    if (!spoken?.voice) throw new AppError(404, 'NOT_FOUND')
    return c.json({ voice: spoken.voice })
  })

  app.get('/api/solo/voice', async (c) => {
    const line = readSpokenLine(c.req.query('line') ?? '', env.ROOM_TOKEN_SECRET, Date.now())
    if (!line || !voiceKey) throw new AppError(404, 'NOT_FOUND')
    const listener = z.uuid().safeParse(c.req.query('listener'))
    const hangUp = listener.success
      ? AbortSignal.any([c.req.raw.signal, takeOver(listener.data)])
      : c.req.raw.signal
    const warn = (event: string) => (error: unknown) => {
      const reason = error instanceof Error ? error.message : 'unknown'
      if (!hangUp.aborted) logger?.warn({ requestId: c.get('requestId'), reason }, event)
      return null
    }
    const reply = (sound: ReadableStream<Uint8Array>) =>
      c.body(sound, 200, {
        'Content-Type': 'application/octet-stream',
        'Cache-Control': 'private, max-age=3600',
      })
    const shelf = line.written ? voiceStore : undefined
    const file = spokenLineFile(line)
    const joinFlight = async (pending: Promise<Uint8Array<ArrayBuffer> | null>) => {
      const shared = await raceWithAbort(pending, hangUp)
      if (hangUp.aborted) return c.body(null, 204)
      return shared ? reply(streamOfBytes(shared)) : null
    }

    if (shelf) {
      const early = inFlightVoices.get(file)
      if (early) {
        const joined = await joinFlight(early)
        if (joined) return joined
      }
    }

    const kept = await shelf?.read(file).catch(warn('story_voice_read_failed'))
    if (kept) return reply(kept)

    let finishFlight: ((sound: Uint8Array<ArrayBuffer> | null) => void) | undefined
    if (shelf) {
      // Check and claim leader slot synchronously (zero awaits between get and set) to prevent races.
      const pending = inFlightVoices.get(file)
      if (pending) {
        const joined = await joinFlight(pending)
        if (joined) return joined
      }
      if (!inFlightVoices.has(file)) {
        let resolveFlight!: (sound: Uint8Array<ArrayBuffer> | null) => void
        const flight = new Promise<Uint8Array<ArrayBuffer> | null>((resolve) => {
          resolveFlight = resolve
        })
        const safetyTimer = setTimeout(() => resolveFlight(null), SPEAK_TIMEOUT_MS + 1000)
        safetyTimer.unref()
        const onLeaderAbort = () => resolveFlight(null)
        hangUp.addEventListener('abort', onLeaderAbort, { once: true })
        inFlightVoices.set(file, flight)
        void flight.finally(() => {
          clearTimeout(safetyTimer)
          hangUp.removeEventListener('abort', onLeaderAbort)
          if (inFlightVoices.get(file) === flight) inFlightVoices.delete(file)
        })
        finishFlight = resolveFlight
      }
    }

    let sound: ReadableStream<Uint8Array> | null
    try {
      // Counted per account: a whole classroom shares one address.
      const player = (await getUserId?.(c.req.raw)) ?? extractClientIp(c.req.raw, ipOptions)
      await enforceLimit(rateLimiter, 'solo-voice', player, SPOKEN_LINES_PER_VISITOR, MINUTE_MS)
      if (!(await caps.allow('voice'))) {
        throw new AppError(429, 'RATE_LIMITED', undefined, { 'Retry-After': '60' })
      }
      sound = await speakLine(line, voiceKey, hangUp, fetchFn).catch(warn('solo_voice_failed'))
    } catch (error) {
      finishFlight?.(null)
      throw error
    }
    if (hangUp.aborted) {
      finishFlight?.(null)
      return c.body(null, 204)
    }
    if (!sound) {
      finishFlight?.(null)
      throw new AppError(502, 'INTERNAL_ERROR')
    }
    if (!shelf) return reply(sound)
    const save = async (whole: Uint8Array<ArrayBuffer>) => {
      await shelf.save(file, whole).catch(warn('story_voice_save_failed'))
    }
    return reply(sound.pipeThrough(keepWholeLine(line.text, save, finishFlight)))
  })
}

function streamOfBytes(bytes: Uint8Array<ArrayBuffer>): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  })
}

function raceWithAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T | null> {
  if (signal.aborted) return Promise.resolve(null)
  return new Promise<T | null>((resolve) => {
    const onAbort = () => resolve(null)
    signal.addEventListener('abort', onAbort, { once: true })
    void promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort)
        resolve(value)
      },
      () => {
        signal.removeEventListener('abort', onAbort)
        resolve(null)
      },
    )
  })
}
