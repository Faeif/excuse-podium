import { Slug, SoloMicRequest, SoloTurnRequest, SoloTurnResponse } from '@ep/contracts'
import { getSoloStory, loadSoloRules, loadStoryVoices, type SoloStory } from '@ep/scenarios'
import type { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { createStoryVoiceStore } from '../adapters/storyVoiceStore.ts'
import { askListener } from '../domain/soloJudge.ts'
import { InvalidSoloMoveError, playSoloTurn } from '../domain/soloPlay.ts'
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
import { extractClientIp } from './rooms.ts'

const MAX_BODY_BYTES = 16 * 1024
const MINUTE_MS = 60_000
/** Nobody signs in to play solo, so these cap what one visitor, and everyone together, can spend. */
const AI_REPLIES_PER_VISITOR = 20
const AI_REPLIES_IN_TOTAL = 200
const DAY_MS = 24 * 60 * MINUTE_MS
const MIC_STARTS_PER_VISITOR = 20
const MIC_STARTS_PER_DAY = 2000
const SPOKEN_LINES_PER_VISITOR = 60
const SPOKEN_LINES_PER_DAY = 6000
/** Time to connect and to hear the last words, on top of the speaking time. */
const MIC_SPARE_SECONDS = 5

interface SoloRouteDeps {
  env: ApiEnv
  logger?: Pick<Logger, 'warn'>
  fetchFn?: typeof fetch
}

const writtenLines = (story: SoloStory) =>
  new Set(
    story.nodes.flatMap((node) => (node.kind === 'scene' ? node.lines.map(({ say }) => say) : [])),
  )

/** Stateless: the player's device keeps the position, so a turn can be repeated safely. */
export function registerSoloRoutes(
  app: Hono<{ Variables: { requestId: string } }>,
  { env, logger, fetchFn }: SoloRouteDeps,
): void {
  const visitorLimiter = new SlidingWindowLimiter(AI_REPLIES_PER_VISITOR, MINUTE_MS)
  const totalLimiter = new SlidingWindowLimiter(AI_REPLIES_IN_TOTAL, MINUTE_MS)
  const visitorMicLimiter = new SlidingWindowLimiter(MIC_STARTS_PER_VISITOR, MINUTE_MS)
  const totalMicLimiter = new SlidingWindowLimiter(MIC_STARTS_PER_DAY, DAY_MS)
  const visitorVoiceLimiter = new SlidingWindowLimiter(SPOKEN_LINES_PER_VISITOR, MINUTE_MS)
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
  const limitBody = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
      throw new AppError(400, 'BAD_REQUEST')
    },
  })

  app.post('/api/solo/:id', limitBody, async (c) => {
    const id = Slug.safeParse(c.req.param('id'))
    const turn = SoloTurnRequest.safeParse(await c.req.json().catch(() => null))
    if (!turn.success) throw new AppError(400, 'BAD_REQUEST')
    const story = id.success ? getSoloStory(id.data, turn.data.locale) : null
    if (!story) throw new AppError(404, 'NOT_FOUND')
    try {
      const { locale, move } = turn.data
      const played = await playSoloTurn(story, move, loadSoloRules(), async (heard) => {
        const allowed =
          visitorLimiter.allow(extractClientIp(c.req.raw)) && totalLimiter.allow('all')
        if (!allowed) return null
        const onFailure = (reason: string) =>
          logger?.warn({ requestId: c.get('requestId'), reason }, 'solo_reply_failed')
        return askListener({ ...heard, story, locale }, { env, fetchFn, onFailure })
      })
      const beats = voiceKey
        ? voiceBeats(played, loadStoryVoices(), locale, env.ROOM_TOKEN_SECRET, writtenLines(story))
        : played.beats
      return c.json(SoloTurnResponse.parse({ ...played, beats }))
    } catch (error) {
      if (error instanceof InvalidSoloMoveError) throw new AppError(409, 'INVALID_PHASE')
      throw error
    }
  })

  app.post('/api/solo/:id/mic', limitBody, async (c) => {
    const id = Slug.safeParse(c.req.param('id'))
    const request = SoloMicRequest.safeParse(await c.req.json().catch(() => null))
    if (!request.success) throw new AppError(400, 'BAD_REQUEST')
    const story = id.success ? getSoloStory(id.data, request.data.locale) : null
    if (!story) throw new AppError(404, 'NOT_FOUND')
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
      languageHints: [request.data.locale],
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
