import { RecordingStatusRequest, RoomCode, RoomSnapshot, type SSEEvent } from '@ep/contracts'
import type { Hono } from 'hono'
import { z } from 'zod'
import type { RedisRoomStore } from '../adapters/pubsub.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import {
  createAudioUploadPlan,
  MAX_AUDIO_CLIP_BYTES,
  SlidingWindowLimiter,
  UploadUrlRequest,
} from '../domain/voice.ts'
import { AppError } from '../lib/errors.ts'

type RecordingRouteDeps = {
  store: RedisRoomStore
  roomTokenSecret: string
  localUploadsEnabled?: boolean
  gcsUpload?: {
    bucket: string
    signerEmail: string
    privateKeyPem: string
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
  const uploadPlanLimiter = new SlidingWindowLimiter(15, 60_000)
  const uploadPutLimiter = new SlidingWindowLimiter(15, 60_000)
  const statusLimiter = new SlidingWindowLimiter(20, 60_000)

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
    if (!uploadPlanLimiter.allow(`${claims.roomCode}:${claims.playerId}`)) {
      throw new AppError(429, 'RATE_LIMITED')
    }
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
      const plan = createAudioUploadPlan({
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
    if (!uploadPutLimiter.allow(`${claims.roomCode}:${claims.playerId}`)) {
      throw new AppError(429, 'RATE_LIMITED')
    }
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
    if (!statusLimiter.allow(`${roomCode.data}:${claims.playerId}`)) {
      throw new AppError(429, 'RATE_LIMITED')
    }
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
      const phaseEndsAt =
        snapshot.recordingWindow.stage === 'finalizing' &&
        seats.every((item) => item.status !== 'recording')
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
      if (result.status === 'ok') return c.json({ status: request.data.status })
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
}
