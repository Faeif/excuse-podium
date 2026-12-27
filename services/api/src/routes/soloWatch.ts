import {
  SoloWatchHeckleRequest,
  SoloWatchState,
  SoloWatchSyncRequest,
  WatchCode,
} from '@ep/contracts'
import type { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import {
  formatWatchSseFrame,
  type SoloWatchHub,
  signWatchToken,
  verifyWatchToken,
  type WatchSubscriber,
} from '../adapters/soloWatch.ts'
import { extractBearerToken } from '../domain/roomToken.ts'
import { checkSafeText } from '../domain/textSafety.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import { AppError } from '../lib/errors.ts'
import { extractClientIp } from './rooms.ts'

const MAX_BODY_BYTES = 16 * 1024
const MINUTE_MS = 60_000
const DEFAULT_PING_MS = 15_000
const MAX_WATCH_SSE_PER_IP = 40

export interface SoloWatchRouteDeps {
  hub: SoloWatchHub
  secret: string
  pingIntervalMs?: number
}

function parseWatchCode(raw: string): string {
  const parsed = WatchCode.safeParse(raw.toUpperCase())
  if (!parsed.success) throw new AppError(404, 'NOT_FOUND')
  return parsed.data
}

export function registerSoloWatchRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  { hub, secret, pingIntervalMs = DEFAULT_PING_MS }: SoloWatchRouteDeps,
): void {
  const createLimiter = new SlidingWindowLimiter(15, MINUTE_MS)
  const syncLimiter = new SlidingWindowLimiter(120, MINUTE_MS)
  const heckleLimiter = new SlidingWindowLimiter(6, MINUTE_MS)
  const sseByIp = new Map<string, number>()
  const encoder = new TextEncoder()
  const limitBody = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
      throw new AppError(400, 'BAD_REQUEST')
    },
  })

  app.post('/api/watch', limitBody, async (c) => {
    const ip = extractClientIp(c.req.raw)
    if (!createLimiter.allow(ip)) throw new AppError(429, 'RATE_LIMITED')
    const parsed = SoloWatchSyncRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const state = await hub.create(parsed.data)
    const watchToken = signWatchToken(state.code, secret)
    return c.json({ code: state.code, watchToken, state: SoloWatchState.parse(state) }, 201)
  })

  app.post('/api/watch/:code/sync', limitBody, async (c) => {
    const code = parseWatchCode(c.req.param('code'))
    const token = extractBearerToken(c.req.header('authorization'))
    if (!token || !verifyWatchToken(token, code, secret)) {
      throw new AppError(401, 'UNAUTHORIZED')
    }
    if (!syncLimiter.allow(code)) throw new AppError(429, 'RATE_LIMITED')
    const parsed = SoloWatchSyncRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const updated = await hub.sync(code, parsed.data)
    if (!updated) throw new AppError(404, 'NOT_FOUND')
    return c.json({ state: SoloWatchState.parse(updated) })
  })

  app.post('/api/watch/:code/heckle', limitBody, async (c) => {
    const code = parseWatchCode(c.req.param('code'))
    const ip = extractClientIp(c.req.raw)
    if (!heckleLimiter.allow(`${code}:${ip}`)) throw new AppError(429, 'RATE_LIMITED')
    const parsed = SoloWatchHeckleRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    if (checkSafeText(`${parsed.data.name}\n${parsed.data.text}`)) {
      throw new AppError(422, 'CONTENT_REFUSED')
    }
    const heckle = await hub.addHeckle(code, parsed.data)
    if (!heckle) throw new AppError(404, 'NOT_FOUND')
    return c.json({ heckle }, 201)
  })

  app.get('/api/watch/:code/stream', async (c) => {
    const code = parseWatchCode(c.req.param('code'))
    const existing = await hub.get(code)
    if (!existing) throw new AppError(404, 'NOT_FOUND')

    const role = c.req.query('role')
    const countAsViewer = role !== 'host'
    const ip = extractClientIp(c.req.raw)
    const active = sseByIp.get(ip) ?? 0
    if (active >= MAX_WATCH_SSE_PER_IP) throw new AppError(429, 'RATE_LIMITED')
    sseByIp.set(ip, active + 1)

    let cleanup = () => {}
    const stream = new ReadableStream<Uint8Array>(
      {
        async start(controller) {
          let closed = false
          let pingTimer: ReturnType<typeof setInterval> | null = null
          let snapshotSent = false
          const buffered: string[] = []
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
          const sub: WatchSubscriber = {
            write: (frame) => {
              if (!snapshotSent) {
                if (buffered.length < 16) buffered.push(frame)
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
            const cur = sseByIp.get(ip) ?? 1
            if (cur <= 1) sseByIp.delete(ip)
            else sseByIp.set(ip, cur - 1)
            void hub.unsubscribe(code, sub, countAsViewer)
            try {
              controller.close()
            } catch {
              // already closed
            }
          }
          if (c.req.raw.signal.aborted) {
            cleanup()
            return
          }
          c.req.raw.signal.addEventListener('abort', cleanup, { once: true })
          try {
            const viewers = await hub.subscribe(code, sub, countAsViewer)
            const latest = (await hub.get(code)) ?? existing
            const snapshot = { ...latest, viewers }
            if (
              !safeEnqueue(
                formatWatchSseFrame({
                  type: 'watch.snapshot',
                  code,
                  seq: snapshot.seq,
                  state: snapshot,
                }),
              )
            ) {
              return
            }
            snapshotSent = true
            for (const frame of buffered) {
              if (!safeEnqueue(frame)) return
            }
            buffered.length = 0
            pingTimer = setInterval(() => {
              safeEnqueue(':ping\n\n')
            }, pingIntervalMs)
          } catch {
            cleanup()
          }
        },
        cancel() {
          cleanup()
        },
      },
      { highWaterMark: 16 },
    )

    return c.newResponse(stream, 200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
  })
}
