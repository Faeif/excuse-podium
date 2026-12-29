import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startSmartPoll } from './smartPoll.ts'

describe('startSmartPoll', () => {
  const listeners = new Map<string, () => void>()
  let visibilityState: 'visible' | 'hidden' = 'visible'

  beforeEach(() => {
    vi.useFakeTimers()
    visibilityState = 'visible'
    listeners.clear()
    vi.stubGlobal('document', {
      get visibilityState() {
        return visibilityState
      },
      addEventListener: (name: string, fn: () => void) => listeners.set(name, fn),
      removeEventListener: (name: string) => listeners.delete(name),
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('backs off exponentially when idle, pauses when hidden, and resets on visibility restore', async () => {
    const tick = vi.fn().mockResolvedValue(false)
    const stop = startSmartPoll({ baseMs: 1000, maxMs: 4000, factor: 2, tick })

    await vi.advanceTimersByTimeAsync(1000)
    expect(tick).toHaveBeenCalledTimes(1)

    // Backed off to 2000ms
    await vi.advanceTimersByTimeAsync(1000)
    expect(tick).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1000)
    expect(tick).toHaveBeenCalledTimes(2)

    // Hide tab -> stops polling completely
    visibilityState = 'hidden'
    listeners.get('visibilitychange')?.()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(tick).toHaveBeenCalledTimes(2)

    // Return to tab -> ticks immediately and resets delay
    visibilityState = 'visible'
    listeners.get('visibilitychange')?.()
    await Promise.resolve()
    expect(tick).toHaveBeenCalledTimes(3)

    stop()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(tick).toHaveBeenCalledTimes(3)
    expect(listeners.size).toBe(0)
  })
})
