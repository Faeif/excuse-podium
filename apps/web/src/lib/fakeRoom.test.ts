import { expect, test, vi } from 'vitest'
import { buildFakePhaseEvent, buildFakeRoomSnapshot } from './fakeRoom.ts'

test('preview challenge deadline uses the shared room rule', () => {
  vi.useFakeTimers()
  try {
    const now = Date.now()
    const snapshot = buildFakeRoomSnapshot('R327', 'classroom-r301', 'CHALLENGE')
    const event = buildFakePhaseEvent('R327', 2, 'CHALLENGE')
    expect(snapshot.phaseEndsAt).toBe(now + snapshot.rules.seconds.challengePick * 1000)
    if (event.type !== 'phase.changed') throw new Error('unexpected event')
    expect(event.phaseEndsAt).toBe(snapshot.phaseEndsAt)
  } finally {
    vi.useRealTimers()
  }
})
