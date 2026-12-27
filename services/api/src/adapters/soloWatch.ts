import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import {
  type SoloWatchHeckle,
  type SoloWatchHeckleRequest,
  SoloWatchState,
  type SoloWatchSyncRequest,
  WatchCode,
} from '@ep/contracts'
import type { Redis } from 'ioredis'
import { z } from 'zod'
import type { Logger } from '../lib/logger.ts'

const WATCH_CHANNEL = 'ep:watch:events'
const WATCH_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const BASE_WATCH_TTL_SECONDS = 2 * 60 * 60
const MAX_HECKLES = 20

const watchStateKey = (code: string) => `ep:watch:${code}:state`
const watchViewersKey = (code: string) => `ep:watch:${code}:viewers`

function watchTtlSeconds(): number {
  const jitter = Math.round(BASE_WATCH_TTL_SECONDS * 0.1 * (Math.random() * 2 - 1))
  return BASE_WATCH_TTL_SECONDS + jitter
}

export function generateWatchCode(): string {
  const bytes = randomBytes(6)
  let code = ''
  for (let i = 0; i < 6; i++) {
    code += WATCH_ALPHABET[(bytes[i] ?? 0) & 31]
  }
  return WatchCode.parse(code)
}

const WatchTokenClaims = z
  .object({
    code: WatchCode,
    exp: z.number().int().positive(),
  })
  .strict()

export function signWatchToken(code: string, secret: string, ttlSeconds = 7200): string {
  const payload = Buffer.from(
    JSON.stringify({ code, exp: Math.floor(Date.now() / 1000) + ttlSeconds }),
    'utf8',
  ).toString('base64url')
  const sig = createHmac('sha256', secret).update(`watch:${payload}`).digest('base64url')
  return `${payload}.${sig}`
}

export function verifyWatchToken(token: string, expectedCode: string, secret: string): boolean {
  const parts = token.split('.')
  if (parts.length !== 2) return false
  const [payload, sig] = parts
  if (!payload || !sig) return false
  const expected = createHmac('sha256', secret).update(`watch:${payload}`).digest('base64url')
  const a = Buffer.from(sig, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false
  try {
    const parsed = WatchTokenClaims.safeParse(
      JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')),
    )
    if (!parsed.success) return false
    return parsed.data.code === expectedCode && parsed.data.exp > Math.floor(Date.now() / 1000)
  } catch {
    return false
  }
}

export type WatchSseEvent =
  | { type: 'watch.snapshot'; code: string; seq: number; state: SoloWatchState }
  | { type: 'watch.state'; code: string; seq: number; state: SoloWatchState }
  | { type: 'watch.heckle'; code: string; seq: number; heckle: SoloWatchHeckle }
  | { type: 'watch.viewers'; code: string; seq: number; viewers: number }

export function formatWatchSseFrame(event: WatchSseEvent): string {
  return `id: ${event.seq}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`
}

export interface WatchSubscriber {
  write: (frame: string) => boolean
  close: () => void
}

const ADD_HECKLE_LUA = `
local stateKey = KEYS[1]
local channel = KEYS[2]
local heckleJson = ARGV[1]
local maxHeckles = tonumber(ARGV[2])
local ttlSec = tonumber(ARGV[3])

local raw = redis.call('GET', stateKey)
if not raw then return '' end
local ok, state = pcall(cjson.decode, raw)
if not ok or type(state) ~= 'table' then return '' end
local okH, heckle = pcall(cjson.decode, heckleJson)
if not okH or type(heckle) ~= 'table' then return '' end

local heckles = type(state.heckles) == 'table' and state.heckles or {}
table.insert(heckles, heckle)
while #heckles > maxHeckles do
  table.remove(heckles, 1)
end
state.heckles = heckles
state.seq = (tonumber(state.seq) or 0) + 1
local encoded = cjson.encode(state)
encoded = string.gsub(encoded, '"meters":{}', '"meters":[]')
encoded = string.gsub(encoded, '"heckles":{}', '"heckles":[]')
redis.call('SET', stateKey, encoded, 'EX', ttlSec)

local envelope = cjson.encode({
  type = 'watch.heckle',
  code = state.code,
  seq = state.seq,
  heckle = heckle,
})
redis.call('PUBLISH', channel, envelope)
return tostring(state.seq)
`

export class SoloWatchHub {
  private readonly listeners = new Map<string, Set<WatchSubscriber>>()
  private readonly memState = new Map<string, SoloWatchState>()
  private readonly memViewers = new Map<string, number>()
  private readonly publisher?: Redis | undefined
  private readonly subscriber?: Redis | undefined
  private readonly logger?: Pick<Logger, 'warn'> | undefined
  private subscribed = false
  private closed = false
  private readonly onMessage = (channel: string, payload: string) => {
    if (channel !== WATCH_CHANNEL) return
    try {
      const event = JSON.parse(payload) as WatchSseEvent
      if (event && typeof event.code === 'string') {
        this.dispatchLocal(event)
      }
    } catch {
      this.logger?.warn({ channel }, 'dropped malformed watch pubsub message')
    }
  }

  constructor(deps: { publisher?: Redis; subscriber?: Redis; logger?: Pick<Logger, 'warn'> } = {}) {
    this.publisher = deps.publisher
    this.subscriber = deps.subscriber
    this.logger = deps.logger
    this.subscriber?.on('message', this.onMessage)
  }

  private totalSubscribers(): number {
    let total = 0
    for (const set of this.listeners.values()) total += set.size
    return total
  }

  private dispatchLocal(event: WatchSseEvent): void {
    const subs = this.listeners.get(event.code)
    if (!subs || subs.size === 0) return
    const frame = formatWatchSseFrame(event)
    for (const sub of [...subs]) {
      let ok = false
      try {
        ok = sub.write(frame)
      } catch {
        ok = false
      }
      if (!ok) {
        void this.unsubscribe(event.code, sub)
      }
    }
  }

  private async publish(event: WatchSseEvent): Promise<void> {
    if (this.publisher) {
      await this.publisher.publish(WATCH_CHANNEL, JSON.stringify(event))
      return
    }
    this.dispatchLocal(event)
  }

  async create(initial: SoloWatchSyncRequest): Promise<SoloWatchState> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateWatchCode()
      const state: SoloWatchState = SoloWatchState.parse({
        ...initial,
        code,
        seq: 1,
        viewers: 0,
        heckles: [],
      })
      if (this.publisher) {
        const ok = await this.publisher.set(
          watchStateKey(code),
          JSON.stringify(state),
          'EX',
          watchTtlSeconds(),
          'NX',
        )
        if (ok) return state
      } else if (!this.memState.has(code)) {
        this.memState.set(code, state)
        this.memViewers.set(code, 0)
        return state
      }
    }
    throw new Error('unable to allocate watch code')
  }

  async get(code: string): Promise<SoloWatchState | null> {
    if (this.publisher) {
      const [raw, viewersRaw] = await Promise.all([
        this.publisher.get(watchStateKey(code)),
        this.publisher.get(watchViewersKey(code)),
      ])
      if (!raw) return null
      const parsed = SoloWatchState.safeParse(JSON.parse(raw))
      if (!parsed.success) return null
      const viewers = Math.max(0, Number(viewersRaw ?? 0) || 0)
      return { ...parsed.data, viewers }
    }
    const state = this.memState.get(code)
    if (!state) return null
    return { ...state, viewers: Math.max(0, this.memViewers.get(code) ?? 0) }
  }

  async sync(code: string, update: SoloWatchSyncRequest): Promise<SoloWatchState | null> {
    const existing = await this.get(code)
    if (!existing) return null
    const next: SoloWatchState = SoloWatchState.parse({
      ...update,
      code,
      seq: existing.seq + 1,
      viewers: existing.viewers,
      heckles: existing.heckles,
    })
    if (this.publisher) {
      await this.publisher.set(watchStateKey(code), JSON.stringify(next), 'EX', watchTtlSeconds())
    } else {
      this.memState.set(code, next)
    }
    await this.publish({ type: 'watch.state', code, seq: next.seq, state: next })
    return next
  }

  async addHeckle(code: string, input: SoloWatchHeckleRequest): Promise<SoloWatchHeckle | null> {
    const heckle: SoloWatchHeckle = {
      id: randomUUID(),
      name: input.name,
      text: input.text,
      ...(input.stamp && { stamp: input.stamp }),
      at: Date.now(),
    }
    if (this.publisher) {
      const result = await this.publisher.eval(
        ADD_HECKLE_LUA,
        2,
        watchStateKey(code),
        WATCH_CHANNEL,
        JSON.stringify(heckle),
        String(MAX_HECKLES),
        String(watchTtlSeconds()),
      )
      if (!result) return null
      return heckle
    }
    const existing = this.memState.get(code)
    if (!existing) return null
    const next: SoloWatchState = {
      ...existing,
      seq: existing.seq + 1,
      heckles: [...existing.heckles, heckle].slice(-MAX_HECKLES),
    }
    this.memState.set(code, next)
    await this.publish({ type: 'watch.heckle', code, seq: next.seq, heckle })
    return heckle
  }

  async subscribe(code: string, sub: WatchSubscriber, countAsViewer: boolean): Promise<number> {
    if (this.closed) throw new Error('watch hub is closed')
    if (this.subscriber && !this.subscribed) {
      await this.subscriber.subscribe(WATCH_CHANNEL)
      this.subscribed = true
    }
    let set = this.listeners.get(code)
    if (!set) {
      set = new Set()
      this.listeners.set(code, set)
    }
    set.add(sub)

    let viewers = 0
    if (countAsViewer) {
      if (this.publisher) {
        viewers = await this.publisher.incr(watchViewersKey(code))
        await this.publisher.expire(watchViewersKey(code), watchTtlSeconds())
      } else {
        viewers = (this.memViewers.get(code) ?? 0) + 1
        this.memViewers.set(code, viewers)
      }
      const state = await this.get(code)
      if (state) {
        await this.publish({ type: 'watch.viewers', code, seq: state.seq, viewers })
      }
    } else {
      viewers = (await this.get(code))?.viewers ?? 0
    }
    return viewers
  }

  async unsubscribe(code: string, sub: WatchSubscriber, countedAsViewer = false): Promise<void> {
    const set = this.listeners.get(code)
    const existed = set?.delete(sub) ?? false
    if (set && set.size === 0) {
      this.listeners.delete(code)
    }
    if (existed && countedAsViewer) {
      let viewers = 0
      if (this.publisher) {
        viewers = Math.max(0, await this.publisher.decr(watchViewersKey(code)).catch(() => 0))
      } else {
        viewers = Math.max(0, (this.memViewers.get(code) ?? 1) - 1)
        this.memViewers.set(code, viewers)
      }
      const state = await this.get(code).catch(() => null)
      if (state && !this.closed) {
        await this.publish({ type: 'watch.viewers', code, seq: state.seq, viewers }).catch(
          () => undefined,
        )
      }
    }
    if (this.subscriber && this.subscribed && this.totalSubscribers() === 0 && !this.closed) {
      this.subscribed = false
      await this.subscriber.unsubscribe(WATCH_CHANNEL).catch(() => undefined)
    }
  }

  async close(): Promise<void> {
    if (this.closed) return
    this.closed = true
    for (const set of this.listeners.values()) {
      for (const sub of [...set]) {
        try {
          sub.close()
        } catch {
          // ignore
        }
      }
    }
    this.listeners.clear()
    this.subscriber?.off('message', this.onMessage)
    if (this.subscriber && this.subscribed) {
      this.subscribed = false
      await this.subscriber.unsubscribe(WATCH_CHANNEL).catch(() => undefined)
    }
  }
}
