import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { keepSayingHere } from './stillHere.ts'

const listeners = new Map<string, () => void>()
const sent = vi.fn(async () => new Response(null, { status: 204 }))

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', sent)
  vi.stubGlobal('document', {
    visibilityState: 'visible',
    addEventListener: (name: string, run: () => void) => listeners.set(name, run),
    removeEventListener: (name: string) => listeners.delete(name),
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  sent.mockClear()
})

test('says so at once, every 15 seconds and when the phone is unlocked, until it stops', () => {
  const stop = keepSayingHere('/api/rooms/R327', 'stream-1', 'token')
  expect(sent).toHaveBeenCalledTimes(1)
  expect(sent).toHaveBeenCalledWith(
    '/api/rooms/R327/here',
    expect.objectContaining({
      body: '{"streamId":"stream-1"}',
      headers: expect.objectContaining({ authorization: 'Bearer token' }),
    }),
  )
  vi.advanceTimersByTime(30_000)
  expect(sent).toHaveBeenCalledTimes(3)
  listeners.get('visibilitychange')?.()
  expect(sent).toHaveBeenCalledTimes(4)
  stop()
  vi.advanceTimersByTime(60_000)
  expect(sent).toHaveBeenCalledTimes(4)
  expect(listeners.size).toBe(0)
})
