import {
  RecordingStatusRequest,
  RoomCode,
  RoomSnapshot,
  type SSEEvent,
  TurnRequest,
} from '@ep/contracts'
import type { Hono } from 'hono'
import { z } from 'zod'
import {
  enforceLimit,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
} from '../adapters/distributedLimits.ts'
import type { FileStore } from '../adapters/fileStore.ts'
import type { RedisRoomStore } from '../adapters/pubsub.ts'
import type { PublishResult } from '../adapters/pubsubPublish.ts'
import {
  isValidMediaKey,
  type MediaKind,
  parseByteRange,
  signMediaToken,
  verifyMediaToken,
} from '../domain/mediaToken.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import { roomSituationIds } from '../domain/situations.ts'
import {
  buildGcsV4SignedUrlAsync,
  createAudioUploadPlanAsync,
  MAX_AUDIO_CLIP_BYTES,
  UploadUrlRequest,
} from '../domain/voice.ts'
import { AppError } from '../lib/errors.ts'
import type { HostSession } from './sse.ts'

function buildTurnRequestForRecording(input: {
  snapshot: RoomSnapshot
  player: RoomSnapshot['players'][number]
  recordingId: number
  status: 'uploaded' | 'typed' | 'failed'
  transcript?: string
  objectKey?: string
  audioClipUrl?: string
}): TurnRequest {
  const { snapshot, player, recordingId, status, transcript, objectKey } = input
  const seatCards = snapshot.sabotageCards.filter((card) => card.targetSeat === player.seat)
  const mustWords = seatCards
    .filter((card) => card.kind === 'must')
    .map((card) => card.word)
    .slice(0, 6)
  const bannedCardEntries = seatCards.filter((card) => card.kind === 'banned').slice(0, 6)
  const bannedWords = bannedCardEntries.map((card) => card.word)
  const bannedCards = bannedCardEntries.map((card) => ({
    word: card.word,
    thrownByPlayerId: card.thrownByPlayerId,
  }))
  const challengeId =
    snapshot.challengeSelections.find((selection) => selection.seat === player.seat)?.challengeId ??
    null
  const elapsedSec =
    snapshot.recordingWindow != null
      ? Math.max(
          0,
          Math.min(
            60,
            snapshot.rules.seconds.record -
              Math.max(0, (snapshot.recordingWindow.captureEndsAt - Date.now()) / 1000),
          ),
        )
      : snapshot.rules.seconds.record

  return TurnRequest.parse({
    turnId: `rec-${recordingId}-s${player.seat}`,
    roomCode: snapshot.code,
    stageId: snapshot.stageId,
    situationId: snapshot.situationId ?? roomSituationIds(snapshot)[0] ?? 's1',
    ...(snapshot.twistId ? { twistId: snapshot.twistId } : {}),
    locale: snapshot.locale,
    seat: player.seat,
    playerId: player.id,
    displayName: player.displayName,
    inputMethod: status === 'typed' ? 'text' : 'voice',
    transcript: transcript ?? '',
    audioClipKey: status === 'uploaded' && objectKey ? objectKey : null,
    ...(input.audioClipUrl ? { audioClipUrl: input.audioClipUrl } : {}),
    durationSeconds: status === 'failed' ? 0 : Math.max(1, Math.round(elapsedSec * 10) / 10),
    mustWords,
    bannedWords,
    bannedCards,
    previousTurnsSummary: [],
    challengeId,
  })
}

type RecordingRouteDeps = {
  store: RedisRoomStore
  roomTokenSecret: string
  rateLimiter?: RateLimiterStore | undefined
  getHostSession?: (req: Request) => Promise<HostSession | null>
  localUploadsEnabled?: boolean
  ttsFileStore?: FileStore | undefined
  publishTurn?: ((request: TurnRequest) => Promise<PublishResult>) | undefined
  gcsUpload?: {
    bucket: string
    signerEmail: string
    privateKeyPem?: string | undefined
    appOrigin: string
    nodeEnv: 'development' | 'test' | 'production'
    fetchFn: typeof fetch
  }
  verifyUpload?: (input: {
    roomCode: string
    recordingId: number
    playerId: string
    seat: number
    objectKey: string
  }) => Promise<boolean>
}

export function registerRecordingRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: RecordingRouteDeps,
): void {
  const rateLimiter = deps.rateLimiter ?? new InMemoryRateLimiterStore()

  const localClaims = (code: string, authorization: string | undefined) => {
    const parsed = RoomCode.safeParse(code.toUpperCase())
    if (!parsed.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const token = extractBearerToken(authorization)
    const claims = token ? verifyPlayerToken(token, deps.roomTokenSecret) : null
    if (!claims || claims.roomCode !== parsed.data) throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (claims.role !== 'defendant') throw new AppError(403, 'FORBIDDEN')
    if (!deps.localUploadsEnabled && !deps.gcsUpload) throw new AppError(503, 'INTERNAL_ERROR')
    return claims
  }

  app.post('/api/rooms/:code/recording-upload', async (c) => {
    const claims = localClaims(c.req.param('code'), c.req.header('authorization'))
    await enforceLimit(
      rateLimiter,
      'rec-upload-plan',
      `${claims.roomCode}:${claims.playerId}`,
      15,
      60_000,
    )
    const key = c.req.header('x-idempotency-key')
    if (!key || !/^[a-zA-Z0-9._:-]{1,32}$/.test(key)) throw new AppError(400, 'BAD_REQUEST')
    let raw: unknown
    try {
      raw = await c.req.json()
    } catch {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const request = UploadUrlRequest.omit({ turnId: true })
      .extend({ recordingId: z.number().int().nonnegative() })
      .safeParse(raw)
    if (!request.success) throw new AppError(400, 'BAD_REQUEST')
    const id = await deps.store.recordingUploads.create(
      {
        roomCode: claims.roomCode,
        playerId: claims.playerId,
        seat: claims.seat,
        ...request.data,
        provider: deps.gcsUpload ? 'gcs' : 'local',
      },
      key,
    )
    if (id === 'revoked') throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (id === 'forbidden') throw new AppError(403, 'FORBIDDEN')
    if (id === 'not_found') throw new AppError(404, 'ROOM_NOT_FOUND')
    if (id === 'invalid' || id === 'conflict') throw new AppError(409, 'INVALID_PHASE')
    if (deps.gcsUpload) {
      const plan = await createAudioUploadPlanAsync({
        roomCode: claims.roomCode,
        seat: claims.seat,
        turnId: id,
        contentType: request.data.contentType,
        sizeBytes: request.data.sizeBytes,
        nodeEnv: deps.gcsUpload.nodeEnv,
        appOrigin: deps.gcsUpload.appOrigin,
        roomTokenSecret: deps.roomTokenSecret,
        gcsBucket: deps.gcsUpload.bucket,
        gcsSignerEmail: deps.gcsUpload.signerEmail,
        gcsPrivateKeyPem: deps.gcsUpload.privateKeyPem,
        createOnly: true,
        fetchFn: deps.gcsUpload.fetchFn,
      })
      return c.json({
        uploadId: id,
        storageMode: 'gcs-v4',
        putUrl: plan.putUrl,
        headers: plan.headers,
      })
    }
    return c.json({
      uploadId: id,
      storageMode: 'local',
      putUrl: `/api/rooms/${claims.roomCode}/recording-upload/${id}`,
      headers: { 'Content-Type': request.data.contentType },
    })
  })

  app.put('/api/rooms/:code/recording-upload/:id', async (c) => {
    const claims = localClaims(c.req.param('code'), c.req.header('authorization'))
    if (!deps.localUploadsEnabled) throw new AppError(503, 'INTERNAL_ERROR')
    await enforceLimit(
      rateLimiter,
      'rec-upload-put',
      `${claims.roomCode}:${claims.playerId}`,
      15,
      60_000,
    )
    if (await deps.store.isPlayerKicked(claims.roomCode, claims.playerId)) {
      throw new AppError(401, 'INVALID_ROOM_TOKEN')
    }
    const contentLengthHeader = c.req.header('content-length')
    if (contentLengthHeader !== undefined) {
      const declaredSize = Number(contentLengthHeader)
      if (!Number.isFinite(declaredSize) || declaredSize > MAX_AUDIO_CLIP_BYTES) {
        throw new AppError(400, 'BAD_REQUEST')
      }
    }
    const reader = c.req.raw.body?.getReader()
    if (!reader) throw new AppError(400, 'BAD_REQUEST')
    const chunks: Uint8Array[] = []
    let size = 0
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      size += chunk.value.byteLength
      if (size > MAX_AUDIO_CLIP_BYTES) {
        await reader.cancel()
        throw new AppError(400, 'BAD_REQUEST')
      }
      chunks.push(chunk.value)
    }
    const result = await deps.store.recordingUploads.put(
      claims.roomCode,
      c.req.param('id'),
      claims.playerId,
      claims.seat,
      c.req.header('content-type') ?? '',
      Buffer.concat(chunks),
    )
    if (result === 'revoked') throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (result === 'forbidden') throw new AppError(403, 'FORBIDDEN')
    if (result !== 'ok') throw new AppError(409, 'INVALID_PHASE')
    return c.body(null, 204)
  })

  app.post('/api/rooms/:code/recording-status', async (c) => {
    const roomCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!roomCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const token = extractBearerToken(c.req.header('authorization'))
    const claims = token ? verifyPlayerToken(token, deps.roomTokenSecret) : null
    if (!claims || claims.roomCode !== roomCode.data) throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (claims.role !== 'defendant') throw new AppError(403, 'FORBIDDEN')
    await enforceLimit(rateLimiter, 'rec-status', `${roomCode.data}:${claims.playerId}`, 20, 60_000)
    if (await deps.store.isPlayerKicked(roomCode.data, claims.playerId)) {
      throw new AppError(401, 'INVALID_ROOM_TOKEN')
    }
    const key = c.req.header('x-idempotency-key')
    if (!key || !/^[a-zA-Z0-9._:-]{1,32}$/.test(key)) throw new AppError(400, 'BAD_REQUEST')

    let raw: unknown
    try {
      raw = await c.req.json()
    } catch {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const request = RecordingStatusRequest.safeParse(raw)
    if (!request.success) throw new AppError(400, 'BAD_REQUEST')

    let uploadVerified = false
    for (let attempt = 0; attempt < 3; attempt++) {
      const snapshot = await deps.store.getSnapshot(roomCode.data)
      if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
      const player = snapshot.players.find((candidate) => candidate.id === claims.playerId)
      if (!player?.connected || player.seat !== claims.seat) throw new AppError(403, 'FORBIDDEN')
      if (
        snapshot.phase !== 'SHOWTIME' ||
        (snapshot.recordingWindow && snapshot.recordingWindow.id !== request.data.recordingId)
      ) {
        throw new AppError(409, 'INVALID_PHASE')
      }
      const current = snapshot.recordingSeats.find((item) => item.seat === player.seat)
      if (!current) throw new AppError(409, 'INVALID_PHASE')
      if (current.status === request.data.status) {
        if (!snapshot.recordingWindow && request.data.status === 'failed')
          throw new AppError(409, 'INVALID_PHASE')
        if (request.data.status === 'typed') {
          const transcript = await deps.store.getRecordingTranscript(
            roomCode.data,
            request.data.recordingId,
            player.seat,
          )
          if (transcript !== request.data.transcript) throw new AppError(409, 'INVALID_PHASE')
        }
        if (request.data.status === 'uploaded') {
          const objectKey = await deps.store.getRecordingObjectKey(
            roomCode.data,
            request.data.recordingId,
            player.seat,
          )
          if (objectKey !== request.data.objectKey) throw new AppError(409, 'INVALID_PHASE')
        }
        return c.json({ status: current.status })
      }
      if (!snapshot.recordingWindow || snapshot.phaseEndsAt === null)
        throw new AppError(409, 'INVALID_PHASE')
      const submitDeadline =
        snapshot.recordingWindow.stage === 'capturing'
          ? snapshot.recordingWindow.captureEndsAt +
            (snapshot.rules.seconds.recordUpload ?? snapshot.rules.seconds.reconnect) * 1000
          : snapshot.phaseEndsAt
      if (Date.now() >= submitDeadline) throw new AppError(409, 'INVALID_PHASE')
      if (current.status !== 'recording') throw new AppError(409, 'INVALID_PHASE')
      if (request.data.status === 'uploaded' && !uploadVerified) {
        const objectKey = request.data.objectKey
        const gcs = deps.gcsUpload
        const verify =
          deps.verifyUpload ??
          (gcs
            ? (input: Parameters<NonNullable<RecordingRouteDeps['verifyUpload']>>[0]) =>
                deps.store.recordingUploads.verifyGcs(input, gcs)
            : deps.localUploadsEnabled
              ? (input: Parameters<NonNullable<RecordingRouteDeps['verifyUpload']>>[0]) =>
                  deps.store.recordingUploads.verify(input)
              : undefined)
        if (
          !objectKey ||
          !verify ||
          !(await verify({
            roomCode: roomCode.data,
            recordingId: request.data.recordingId,
            playerId: player.id,
            seat: player.seat,
            objectKey,
          }))
        )
          throw new AppError(409, 'INVALID_PHASE')
        uploadVerified = true
      }

      const nowMs = Date.now()
      const seats = snapshot.recordingSeats.map((item) =>
        item.seat === player.seat
          ? {
              ...item,
              status: request.data.status,
            }
          : item,
      )
      const phaseEndsAt = seats.every((item) => item.status !== 'recording')
        ? nowMs
        : snapshot.phaseEndsAt
      const next = RoomSnapshot.parse({
        ...snapshot,
        seq: snapshot.seq + 1,
        serverNow: nowMs,
        phaseEndsAt,
        recordingSeats: seats,
      })
      const event: SSEEvent = {
        type: 'recording.status',
        roomCode: roomCode.data,
        seq: next.seq,
        serverNow: next.serverNow,
        seat: player.seat,
        status: request.data.status,
      }
      const result = await deps.store.commitTransition(
        snapshot.seq,
        next,
        event,
        phaseEndsAt,
        `recording:${request.data.recordingId}:${player.seat}:${request.data.status}:${key}`,
        request.data.status === 'typed' && request.data.transcript
          ? {
              recordingId: request.data.recordingId,
              seat: player.seat,
              playerId: player.id,
              transcript: request.data.transcript,
            }
          : request.data.status === 'uploaded' && request.data.objectKey
            ? {
                recordingId: request.data.recordingId,
                seat: player.seat,
                playerId: player.id,
                objectKey: request.data.objectKey,
                provider: deps.gcsUpload ? 'gcs' : 'local',
              }
            : undefined,
        {
          phase: 'SHOWTIME',
          playerId: player.id,
          seat: player.seat,
          recordingId: request.data.recordingId,
        },
      )
      if (result.status === 'ok') {
        const { objectKey, transcript } = request.data
        const audioClipUrl =
          objectKey && !transcript && deps.gcsUpload
            ? await deps.store.recordingUploads.signGcsRead(
                roomCode.data,
                objectKey,
                deps.gcsUpload,
              )
            : undefined
        const turnRequest = buildTurnRequestForRecording({
          snapshot: result.snapshot,
          player,
          recordingId: request.data.recordingId,
          status: request.data.status,
          transcript,
          objectKey,
          audioClipUrl,
        })
        let dispatchedViaPubSub = false
        if (typeof deps.publishTurn === 'function') {
          const pubResult = await deps.publishTurn(turnRequest)
          dispatchedViaPubSub = pubResult.published
        }
        if (!dispatchedViaPubSub && typeof deps.store.enqueueTurnRequest === 'function') {
          await deps.store.enqueueTurnRequest(turnRequest)
        }
        return c.json({ status: request.data.status, turnId: turnRequest.turnId })
      }
      if (result.status === 'not_found') throw new AppError(404, 'ROOM_NOT_FOUND')
      if (result.status === 'revoked') throw new AppError(401, 'INVALID_ROOM_TOKEN')
      if (result.status === 'forbidden') throw new AppError(403, 'FORBIDDEN')
      if (result.status === 'deadline_expired' || result.status === 'upload_invalid')
        throw new AppError(409, 'INVALID_PHASE')
      if (result.status === 'deduplicated') {
        if (request.data.status === 'typed') {
          const transcript = await deps.store.getRecordingTranscript(
            roomCode.data,
            request.data.recordingId,
            player.seat,
          )
          if (transcript !== request.data.transcript) throw new AppError(409, 'INVALID_PHASE')
        } else if (request.data.status === 'uploaded') {
          const objectKey = await deps.store.getRecordingObjectKey(
            roomCode.data,
            request.data.recordingId,
            player.seat,
          )
          if (objectKey !== request.data.objectKey) throw new AppError(409, 'INVALID_PHASE')
        }
        return c.json({ status: request.data.status })
      }
    }
    throw new AppError(409, 'INVALID_PHASE')
  })

  app.get('/api/rooms/:code/media/token', async (c) => {
    const parsedCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!parsedCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const kind = c.req.query('kind')
    const key = c.req.query('key')?.trim() ?? ''
    if ((kind !== 'clip' && kind !== 'tts') || !isValidMediaKey(key)) {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const snapshot = await deps.store.getSnapshot(parsedCode.data)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')

    const hostSession = deps.getHostSession ? await deps.getHostSession(c.req.raw) : null
    const isHost = Boolean(
      hostSession && snapshot.players.some((p) => p.role === 'host' && p.id === hostSession.userId),
    )
    if (!isHost) {
      const token = extractBearerToken(c.req.header('authorization'))
      const claims = token ? verifyPlayerToken(token, deps.roomTokenSecret) : null
      if (!claims || claims.roomCode !== parsedCode.data) {
        throw new AppError(401, 'UNAUTHORIZED')
      }
      if (await deps.store.isPlayerKicked(parsedCode.data, claims.playerId)) {
        throw new AppError(401, 'INVALID_ROOM_TOKEN')
      }
    }

    const expMs = Date.now() + 5 * 60_000
    const sig = signMediaToken(
      { roomCode: parsedCode.data, kind, key, expMs },
      deps.roomTokenSecret,
    )
    const url = `/api/rooms/${parsedCode.data}/media/${kind}/${encodeURIComponent(key)}?exp=${expMs}&sig=${encodeURIComponent(sig)}`
    return c.json({ url, expMs })
  })

  app.get('/api/rooms/:code/media/:kind/:key', async (c) => {
    const parsedCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!parsedCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const kindRaw = c.req.param('kind')
    const key = c.req.param('key')
    if ((kindRaw !== 'clip' && kindRaw !== 'tts') || !isValidMediaKey(key)) {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const kind: MediaKind = kindRaw

    const expRaw = Number(c.req.query('exp'))
    const sig = c.req.query('sig') ?? ''
    const hasValidSig =
      Boolean(sig) &&
      verifyMediaToken(
        { roomCode: parsedCode.data, kind, key, expMs: expRaw, sig },
        deps.roomTokenSecret,
      )
    if (!hasValidSig) {
      const snapshot = await deps.store.getSnapshot(parsedCode.data)
      if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
      const hostSession = deps.getHostSession ? await deps.getHostSession(c.req.raw) : null
      const isHost = Boolean(
        hostSession &&
          snapshot.players.some((p) => p.role === 'host' && p.id === hostSession.userId),
      )
      if (!isHost) throw new AppError(401, 'UNAUTHORIZED')
    }

    const media =
      kind === 'clip'
        ? await deps.store.getLocalRecordingClip(parsedCode.data, key)
        : await deps.store.getLocalTtsAudio(parsedCode.data, key)

    if (!media && kind === 'tts' && deps.ttsFileStore) {
      const gcsObjectKey = `rooms/${parsedCode.data}/tts/${key}`
      const stream = await deps.ttsFileStore.read(gcsObjectKey).catch(() => null)
      if (stream) {
        return c.body(stream, 200, {
          'Content-Type': 'audio/mpeg',
          'Cache-Control': 'private, max-age=300',
        })
      }
    }

    if (!media && deps.gcsUpload) {
      const gcsObjectKey =
        kind === 'tts' ? `rooms/${parsedCode.data}/tts/${key}` : `rooms/${parsedCode.data}/${key}`
      const signedGetUrl = await buildGcsV4SignedUrlAsync({
        method: 'GET',
        bucket: deps.gcsUpload.bucket,
        objectKey: gcsObjectKey,
        signerEmail: deps.gcsUpload.signerEmail,
        privateKeyPem: deps.gcsUpload.privateKeyPem,
        expiresSeconds: 120,
        fetchFn: deps.gcsUpload.fetchFn,
      })
      return c.redirect(signedGetUrl, 302)
    }

    if (!media) throw new AppError(404, 'NOT_FOUND')

    const total = media.body.length
    const range = parseByteRange(c.req.header('range'), total)
    if (range.status === 416) {
      return c.newResponse(null, 416, {
        'Content-Range': `bytes */${total}`,
        'Accept-Ranges': 'bytes',
      })
    }
    const slice = media.body.subarray(range.start, range.end + 1)
    const headers: Record<string, string> = {
      'Content-Type': media.contentType,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(slice.length),
      'Cache-Control': 'private, max-age=300',
    }
    if (range.status === 206) {
      headers['Content-Range'] = `bytes ${range.start}-${range.end}/${total}`
    }
    return c.newResponse(new Uint8Array(slice), range.status, headers)
  })
}
