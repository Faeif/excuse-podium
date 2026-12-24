import { randomUUID } from 'node:crypto'
import {
  DRAFT_VERSION,
  findStoryProblems,
  Locale,
  Slug,
  SoloMicRequest,
  SoloTurnRequest,
  SoloTurnResponse,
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
import type { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { createStoryVoiceStore } from '../adapters/storyVoiceStore.ts'
import { askListener, questionAt } from '../domain/soloJudge.ts'
import { type Ask, InvalidSoloMoveError, playSoloTurn } from '../domain/soloPlay.ts'
import {
  keepWholeLine,
  readSpokenLine,
  SPEAK_TIMEOUT_MS,
  speakLine,
  spokenLineFile,
  voiceBeats,
} from '../domain/soloVoice.ts'
import { mintSonioxTempKey, SlidingWindowLimiter } from '../domain/voice.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import type { Logger } from '../lib/logger.ts'
import type { CreatedStorySource } from './createdStories.ts'
import { extractClientIp } from './rooms.ts'

const MAX_BODY_BYTES = 16 * 1024
const MAX_TRY_BYTES = 1_000_000
const MINUTE_MS = 60_000
/** Nobody signs in to play solo, so these cap what one visitor, and everyone together, can spend. */
const AI_REPLIES_PER_VISITOR = 20
const AI_REPLIES_IN_TOTAL = 200
const DAY_MS = 24 * 60 * MINUTE_MS
const MIC_STARTS_PER_VISITOR = 20
const MIC_STARTS_PER_DAY = 2000
const SPOKEN_LINES_PER_VISITOR = 60
const SPOKEN_LINES_PER_DAY = 6000
/** Opening a story over and over must not fill the count of plays. */
const COUNTED_PLAYS_PER_VISITOR = 20
/** Time to connect and to hear the last words, on top of the speaking time. */
const MIC_SPARE_SECONDS = 5

interface SoloRouteDeps {
  env: ApiEnv
  logger?: Pick<Logger, 'warn'>
  fetchFn?: typeof fetch
  created?: CreatedStorySource | undefined
  getUserId?: ((req: Request) => Promise<string | null>) | undefined
}

const writtenLines = (story: SoloStory) =>
  new Set(
    story.nodes.flatMap((node) => {
      if (node.kind === 'scene') return node.lines.map(({ say }) => say)
      const question = questionAt(node)
      if (!question) return []
      const { options, say } = question
      return [...options, ...(say ? [say.believed, say.doubted] : [])].flatMap(
        ({ reply }) => reply?.say ?? [],
      )
    }),
  )

/** Stateless: the player's device keeps the position, so a turn can be repeated safely. */
export function registerSoloRoutes(
  app: Hono<{ Variables: { requestId: string } }>,
  { env, logger, fetchFn, created, getUserId }: SoloRouteDeps,
): void {
  const visitorLimiter = new SlidingWindowLimiter(AI_REPLIES_PER_VISITOR, MINUTE_MS)
  const totalLimiter = new SlidingWindowLimiter(AI_REPLIES_IN_TOTAL, MINUTE_MS)
  const visitorMicLimiter = new SlidingWindowLimiter(MIC_STARTS_PER_VISITOR, MINUTE_MS)
  const totalMicLimiter = new SlidingWindowLimiter(MIC_STARTS_PER_DAY, DAY_MS)
  const visitorVoiceLimiter = new SlidingWindowLimiter(SPOKEN_LINES_PER_VISITOR, MINUTE_MS)
  const playLimiter = new SlidingWindowLimiter(COUNTED_PLAYS_PER_VISITOR, MINUTE_MS)
  const totalVoiceLimiter = new SlidingWindowLimiter(SPOKEN_LINES_PER_DAY, DAY_MS)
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
    ? createStoryVoiceStore(env.STORY_VOICE_BUCKET, fetchFn)
    : undefined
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
    if (written) return { story: written, locale: asked, canRemix: true }
    const made = id.success ? await created?.find(req, id.data, version) : null
    if (!made) throw new AppError(404, 'NOT_FOUND')
    const { locale } = made.story
    const { version: current, story } = made
    const canRemix = story.remix && current !== DRAFT_VERSION
    return { story: createdSoloStory(story), locale, version: current, canRemix }
  }

  const listenerFor =
    (req: Request, requestId: string, story: SoloStory, locale: Locale): Ask =>
    async (heard) => {
      const allowed = visitorLimiter.allow(extractClientIp(req)) && totalLimiter.allow('all')
      if (!allowed) return null
      const onFailure = (reason: string) => logger?.warn({ requestId, reason }, 'solo_reply_failed')
      return askListener({ ...heard, story, locale }, { env, fetchFn, onFailure })
    }

  app.post('/api/my-stories/try', limitTo(MAX_TRY_BYTES), async (c) => {
    if (!(await getUserId?.(c.req.raw))) throw new AppError(401, 'UNAUTHORIZED')
    const request = TryExcuseRequest.safeParse(await c.req.json().catch(() => null))
    if (!request.success) throw new AppError(400, 'BAD_REQUEST')
    const { story: whole, scene, text } = request.data
    const alone = storyAround(whole, scene)
    if (!alone || findStoryProblems(alone).length > 0) throw new AppError(422, 'BAD_REQUEST')
    const story = createdSoloStory(alone)
    const { bonds } = startStory(story)
    const state = { nodeId: `q-${scene}`, bonds: { ...bonds }, clues: [], flags: [], usedWords: [] }
    const ask = listenerFor(c.req.raw, c.get('requestId'), story, whole.locale)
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

  app.post('/api/solo/:id', limitBody, async (c) => {
    const turn = SoloTurnRequest.safeParse(await c.req.json().catch(() => null))
    if (!turn.success) throw new AppError(400, 'BAD_REQUEST')
    const { locale: asked, move } = turn.data
    const wanted =
      move.kind !== 'start' ? move.state.version : move.draft ? DRAFT_VERSION : undefined
    const { req } = c
    const { story, locale, version, canRemix } = await findStory(
      req.raw,
      req.param('id'),
      asked,
      wanted,
    )
    try {
      const ask = listenerFor(req.raw, c.get('requestId'), story, locale)
      const played = await playSoloTurn(story, move, loadSoloRules(), ask)
      const isDraft = version === DRAFT_VERSION
      if (isDraft && played.next.kind === 'ending') {
        await created?.finishDraft(req.raw, req.param('id'))
      }
      // A draft still changes, so its lines are not worth keeping.
      const kept = isDraft ? new Set<string>() : writtenLines(story)
      const beats = voiceKey
        ? voiceBeats(played, loadStoryVoices(), locale, env.ROOM_TOKEN_SECRET, kept)
        : played.beats
      const isStart = move.kind === 'start'
      const isCounted =
        !isDraft && created && (!isStart || playLimiter.allow(extractClientIp(req.raw)))
      const play = isStart ? randomUUID() : move.state.play
      if (isCounted && play) {
        const turn = { play, slug: req.param('id'), version, isStart, at: played.state.nodeId }
        await created.recordTurn({ ...turn, next: played.next }).catch((error: unknown) => {
          const reason = error instanceof Error ? error.message : 'unknown'
          logger?.warn({ requestId: c.get('requestId'), reason }, 'play_not_counted')
        })
      }
      const state = {
        ...played.state,
        ...(version !== undefined && { version }),
        ...(isCounted && play && { play }),
      }
      const next =
        canRemix && played.next.kind === 'ending' ? { ...played.next, canRemix } : played.next
      return c.json(SoloTurnResponse.parse({ ...played, state, beats, next }))
    } catch (error) {
      if (error instanceof InvalidSoloMoveError) throw new AppError(409, 'INVALID_PHASE')
      throw error
    }
  })

  app.post('/api/solo/:id/mic', limitBody, async (c) => {
    const request = SoloMicRequest.safeParse(await c.req.json().catch(() => null))
    if (!request.success) throw new AppError(400, 'BAD_REQUEST')
    const { locale: asked, version } = request.data
    const { story, locale } = await findStory(c.req.raw, c.req.param('id'), asked, version)
    if (!visitorMicLimiter.allow(extractClientIp(c.req.raw)) || !totalMicLimiter.allow('all')) {
      throw new AppError(429, 'RATE_LIMITED')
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
      enableSpeakerDiarization: false,
      maxSessionSeconds: speakSeconds + MIC_SPARE_SECONDS,
      fetchFn,
    })
    return c.json({ tempApiKey, sttConfig, speakSeconds, pauseMs })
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
    const kept = await shelf?.read(file).catch(warn('story_voice_read_failed'))
    if (kept) return reply(kept)

    if (!visitorVoiceLimiter.allow(extractClientIp(c.req.raw)) || !totalVoiceLimiter.allow('all')) {
      throw new AppError(429, 'RATE_LIMITED')
    }
    const sound = await speakLine(line, voiceKey, hangUp, fetchFn).catch(warn('solo_voice_failed'))
    if (hangUp.aborted) return c.body(null, 204)
    if (!sound) throw new AppError(502, 'INTERNAL_ERROR')
    if (!shelf) return reply(sound)
    const save = async (whole: Uint8Array<ArrayBuffer>) => {
      await shelf.save(file, whole).catch(warn('story_voice_save_failed'))
    }
    return reply(sound.pipeThrough(keepWholeLine(line.text, save)))
  })
}
