import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { keepSayingHere } from './stillHere.ts'

const listeners = new Map<string, () => void>()
const sent = vi.fn(async () => new Response(null, { status: 204 }))
let visibilityState: 'visible' | 'hidden' = 'visible'

beforeEach(() => {
  vi.useFakeTimers()
  visibilityState = 'visible'
  vi.stubGlobal('fetch', sent)
  vi.stubGlobal('document', {
    get visibilityState() {
      return visibilityState
    },
    addEventListener: (name: string, run: () => void) => listeners.set(name, run),
    removeEventListener: (name: string) => listeners.delete(name),
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  sent.mockClear()
})

test('says so at once, every 25 seconds while visible, pauses when hidden, and fires on unlock', () => {
  const stop = keepSayingHere('/api/rooms/R327', 'stream-1', 'token')
  expect(sent).toHaveBeenCalledTimes(1)
  expect(sent).toHaveBeenCalledWith(
    '/api/rooms/R327/here',
    expect.objectContaining({
      body: '{"streamId":"stream-1"}',
      headers: expect.objectContaining({ authorization: 'Bearer token' }),
    }),
  )
  vi.advanceTimersByTime(50_000)
  expect(sent).toHaveBeenCalledTimes(3)
  visibilityState = 'hidden'
  vi.advanceTimersByTime(50_000)
  expect(sent).toHaveBeenCalledTimes(3)
  visibilityState = 'visible'
  listeners.get('visibilitychange')?.()
  expect(sent).toHaveBeenCalledTimes(4)
  stop()
  vi.advanceTimersByTime(60_000)
  expect(sent).toHaveBeenCalledTimes(4)
  expect(listeners.size).toBe(0)
})
