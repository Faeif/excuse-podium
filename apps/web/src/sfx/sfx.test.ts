import { describe, expect, test, vi } from 'vitest'
import { envelope } from './sfx.ts'

describe('envelope', () => {
  test('schedules gain attack and release relative to delayed startTime', () => {
    const setValueAtTime = vi.fn()
    const exponentialRampToValueAtTime = vi.fn()
    const connect = vi.fn()
    const fakeCtx = {
      currentTime: 10,
      destination: {},
      createGain: () => ({
        gain: { setValueAtTime, exponentialRampToValueAtTime },
        connect,
      }),
    } as unknown as AudioContext

    envelope(fakeCtx, 0.2, 0.005, 0.18, 10.1)

    expect(setValueAtTime).toHaveBeenCalledWith(0.0001, 10.1)
    expect(exponentialRampToValueAtTime).toHaveBeenNthCalledWith(1, 0.2, 10.105)
    expect(exponentialRampToValueAtTime).toHaveBeenNthCalledWith(2, 0.0001, 10.285)
    expect(connect).toHaveBeenCalledWith(fakeCtx.destination)
  })
})
