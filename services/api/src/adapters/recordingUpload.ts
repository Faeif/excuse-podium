import { randomUUID } from 'node:crypto'
import type { Redis } from 'ioredis'
import { z } from 'zod'
import {
  ALLOWED_AUDIO_MIMES,
  buildGcsV4SignedUrlAsync,
  MAX_AUDIO_CLIP_BYTES,
  UPLOAD_PUT_TTL_SECONDS,
} from '../domain/voice.ts'
import { runLuaScript } from './redisLua.ts'

const Intent = z
  .object({
    id: z.string().uuid(),
    roomCode: z.string(),
    recordingId: z.number().int().nonnegative(),
    playerId: z.string(),
    seat: z.number().int().positive(),
    contentType: z.string(),
    sizeBytes: z.number().int().min(1).max(MAX_AUDIO_CLIP_BYTES),
    provider: z.enum(['local', 'gcs']).default('local'),
  })
  .strict()
type Intent = z.infer<typeof Intent>

// Long enough for the judging queue to drain, short enough that a leaked link soon dies.
const CLIP_READ_TTL_SECONDS = 600

function gcsClipKey(intent: Intent): string | null {
  const ext = ALLOWED_AUDIO_MIMES[intent.contentType as keyof typeof ALLOWED_AUDIO_MIMES]
  return ext ? `rooms/${intent.roomCode}/s${intent.seat}-${intent.id}.${ext}` : null
}

// All touched keys declared in KEYS[1..4] (Upstash & Redis Cluster Lua-safe)
const CREATE = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 'not_found' end
local ok, room = pcall(cjson.decode, raw)
if not ok or type(room) ~= 'table' then return 'invalid' end
local okPayload, payload = pcall(cjson.decode, ARGV[1])
if not okPayload or type(payload) ~= 'table' then return 'invalid' end
if redis.call('SISMEMBER', KEYS[2], payload.playerId) == 1 then return 'revoked' end
local actor
for _, player in ipairs(room.players or {}) do
  if player.id == payload.playerId then actor = player break end
end
if not actor or not actor.connected or actor.role ~= 'defendant' or actor.seat ~= payload.seat then return 'forbidden' end
local window = room.recordingWindow
if room.phase ~= 'SHOWTIME' or type(window) ~= 'table' or window.id ~= payload.recordingId then return 'invalid' end
local deadline = tonumber(room.phaseEndsAt)
local now = redis.call('TIME')
local nowMs = tonumber(now[1]) * 1000 + math.floor(tonumber(now[2]) / 1000)
if window.stage == 'capturing' then deadline = tonumber(window.captureEndsAt) + (tonumber(room.rules.seconds.recordUpload) or tonumber(room.rules.seconds.reconnect)) * 1000 end
if not deadline or nowMs >= deadline then return 'invalid' end
local seat
for _, entry in ipairs(room.recordingSeats or {}) do if entry.seat == payload.seat then seat = entry break end end
if not seat or seat.status ~= 'recording' then return 'invalid' end
local previous = redis.call('GET', KEYS[3])
if previous then
  local okSaved, saved = pcall(cjson.decode, previous)
  if not okSaved or type(saved) ~= 'table' or not saved.id then return 'invalid' end
  if saved.playerId ~= payload.playerId or saved.contentType ~= payload.contentType or saved.sizeBytes ~= payload.sizeBytes or saved.provider ~= payload.provider then return 'conflict' end
  return saved.id
end
redis.call('SET', KEYS[4], ARGV[1], 'EX', ARGV[2])
redis.call('SET', KEYS[3], ARGV[1], 'EX', ARGV[2])
return payload.id
`

const PUT = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 'invalid' end
local okIntent, intent = pcall(cjson.decode, raw)
if not okIntent or type(intent) ~= 'table' or intent.provider ~= 'local' then return 'invalid' end
if intent.playerId ~= ARGV[1] or intent.seat ~= tonumber(ARGV[2]) or intent.contentType ~= ARGV[3] or intent.sizeBytes ~= string.len(ARGV[4]) then return 'invalid' end
if redis.call('SISMEMBER', KEYS[3], intent.playerId) == 1 then return 'revoked' end
local roomRaw = redis.call('GET', KEYS[4])
if not roomRaw then return 'invalid' end
local okRoom, room = pcall(cjson.decode, roomRaw)
if not okRoom or type(room) ~= 'table' then return 'invalid' end
if room.phase ~= 'SHOWTIME' or type(room.recordingWindow) ~= 'table' or room.recordingWindow.id ~= intent.recordingId then return 'invalid' end
local actor
for _, player in ipairs(room.players or {}) do if player.id == intent.playerId then actor = player break end end
if not actor or not actor.connected or actor.role ~= 'defendant' or actor.seat ~= intent.seat then return 'forbidden' end
local deadline = tonumber(room.phaseEndsAt)
if room.recordingWindow.stage == 'capturing' then deadline = tonumber(room.recordingWindow.captureEndsAt) + (tonumber(room.rules.seconds.recordUpload) or tonumber(room.rules.seconds.reconnect)) * 1000 end
local now = redis.call('TIME')
if not deadline or tonumber(now[1]) * 1000 + math.floor(tonumber(now[2]) / 1000) >= deadline then return 'invalid' end
local existing = redis.call('GET', KEYS[2])
if existing then if existing == ARGV[4] then return 'ok' else return 'conflict' end end
local ttl = redis.call('PTTL', KEYS[1])
if ttl <= 0 then return 'invalid' end
redis.call('SET', KEYS[2], ARGV[4], 'PX', ttl)
return 'ok'
`

export class RecordingUploadStorage {
  constructor(private readonly redis: Redis) {}

  async create(
    input: Omit<Intent, 'id' | 'provider'> & { provider?: 'local' | 'gcs' },
    idempotencyKey: string,
  ): Promise<string> {
    const intent = Intent.parse({ ...input, id: randomUUID() })
    const prefix = `ep:room:${intent.roomCode}:recording-upload:`
    const idem = `${prefix}idem:${intent.recordingId}:${intent.seat}:${idempotencyKey}`
    // Strictly exceed the 60s signed URL window so late uploads never fail Redis eviction early
    const ttl = UPLOAD_PUT_TTL_SECONDS + 30 + Math.floor(Math.random() * 10)
    return String(
      await runLuaScript(
        this.redis,
        CREATE,
        4,
        `ep:room:${intent.roomCode}:state`,
        `ep:room:${intent.roomCode}:kicked`,
        idem,
        `${prefix}intent:${intent.id}`,
        JSON.stringify(intent),
        String(ttl),
      ),
    )
  }

  async getIntent(roomCode: string, id: string): Promise<Intent | null> {
    if (!z.string().uuid().safeParse(id).success) return null
    const raw = await this.redis.get(`ep:room:${roomCode}:recording-upload:intent:${id}`)
    if (!raw) return null
    try {
      const parsed = Intent.safeParse(JSON.parse(raw))
      return parsed.success && parsed.data.roomCode === roomCode ? parsed.data : null
    } catch {
      return null
    }
  }

  async signGcsRead(
    roomCode: string,
    id: string,
    config: {
      bucket: string
      signerEmail: string
      privateKeyPem?: string | undefined
      fetchFn?: typeof fetch
    },
  ): Promise<string | undefined> {
    const intent = await this.getIntent(roomCode, id)
    const objectKey = intent?.provider === 'gcs' ? gcsClipKey(intent) : null
    if (!objectKey) return undefined
    return buildGcsV4SignedUrlAsync({
      method: 'GET',
      bucket: config.bucket,
      objectKey,
      signerEmail: config.signerEmail,
      privateKeyPem: config.privateKeyPem,
      expiresSeconds: CLIP_READ_TTL_SECONDS,
      fetchFn: config.fetchFn,
    })
  }

  async verifyGcs(
    input: {
      roomCode: string
      recordingId: number
      playerId: string
      seat: number
      objectKey: string
    },
    config: {
      bucket: string
      signerEmail: string
      privateKeyPem?: string | undefined
      fetchFn: typeof fetch
    },
  ): Promise<boolean> {
    const intent = await this.getIntent(input.roomCode, input.objectKey)
    if (
      intent?.provider !== 'gcs' ||
      intent.recordingId !== input.recordingId ||
      intent.playerId !== input.playerId ||
      intent.seat !== input.seat
    )
      return false
    const storageObjectKey = gcsClipKey(intent)
    if (!storageObjectKey) return false
    let response: Response
    try {
      const url = await buildGcsV4SignedUrlAsync({
        method: 'HEAD',
        bucket: config.bucket,
        objectKey: storageObjectKey,
        signerEmail: config.signerEmail,
        privateKeyPem: config.privateKeyPem,
        expiresSeconds: UPLOAD_PUT_TTL_SECONDS,
        fetchFn: config.fetchFn,
      })
      response = await config.fetchFn(url, { method: 'HEAD', signal: AbortSignal.timeout(5000) })
    } catch {
      return false
    }
    const generation = response.headers.get('x-goog-generation')
    if (
      !response.ok ||
      Number(response.headers.get('content-length')) !== intent.sizeBytes ||
      response.headers.get('content-type')?.toLowerCase().replace(/\s+/g, '') !==
        intent.contentType ||
      !generation ||
      !/^\d{1,30}$/.test(generation)
    )
      return false
    const prefix = `ep:room:${input.roomCode}:recording-upload:`
    const proof = JSON.stringify({ id: intent.id, objectKey: storageObjectKey, generation })
    const script = `local raw = redis.call('GET', KEYS[1]); if not raw then return 0 end; local ok, value = pcall(cjson.decode, raw); if not ok or type(value) ~= 'table' or value.id ~= ARGV[1] then return 0 end; local ttl = redis.call('PTTL', KEYS[1]); if ttl <= 0 then return 0 end; redis.call('SET', KEYS[2], ARGV[2], 'PX', ttl); return 1`
    return (
      Number(
        await runLuaScript(
          this.redis,
          script,
          2,
          `${prefix}intent:${intent.id}`,
          `${prefix}proof:${intent.id}`,
          intent.id,
          proof,
        ),
      ) === 1
    )
  }

  async put(
    roomCode: string,
    id: string,
    playerId: string,
    seat: number,
    contentType: string,
    body: Buffer,
  ): Promise<string> {
    if (!z.string().uuid().safeParse(id).success || body.length > MAX_AUDIO_CLIP_BYTES)
      return 'invalid'
    const normalizedMime = contentType.trim().toLowerCase().replace(/\s+/g, '')
    const prefix = `ep:room:${roomCode}:recording-upload:`
    return String(
      await runLuaScript(
        this.redis,
        PUT,
        4,
        `${prefix}intent:${id}`,
        `${prefix}object:${id}`,
        `ep:room:${roomCode}:kicked`,
        `ep:room:${roomCode}:state`,
        playerId,
        String(seat),
        normalizedMime,
        body,
      ),
    )
  }

  async verify(input: {
    roomCode: string
    recordingId: number
    playerId: string
    seat: number
    objectKey: string
  }): Promise<boolean> {
    if (!z.string().uuid().safeParse(input.objectKey).success) return false
    const prefix = `ep:room:${input.roomCode}:recording-upload:`
    const [raw, body] = await Promise.all([
      this.redis.get(`${prefix}intent:${input.objectKey}`),
      this.redis.getBuffer(`${prefix}object:${input.objectKey}`),
    ])
    if (!raw || !body) return false
    let data: unknown
    try {
      data = JSON.parse(raw)
    } catch {
      return false
    }
    const parsed = Intent.safeParse(data)
    if (!parsed.success || parsed.data.provider !== 'local') return false
    const intent = parsed.data
    return (
      intent.id === input.objectKey &&
      intent.roomCode === input.roomCode &&
      intent.recordingId === input.recordingId &&
      intent.playerId === input.playerId &&
      intent.seat === input.seat &&
      body.length === intent.sizeBytes
    )
  }
}
