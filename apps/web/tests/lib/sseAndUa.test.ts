import { describe, expect, test } from 'vitest'
import {
  buildFakePhaseEvent,
  buildFakeRoomSnapshot,
  isFakeRoomEnabled,
} from '../../src/lib/fakeRoom.ts'
import {
  computeReconnectDelayMs,
  INITIAL_ROOM_STREAM_STATE,
  roomStreamReducer,
} from '../../src/lib/sse.ts'
import { detectInAppBrowser, getInAppBrowserBannerText } from '../../src/lib/ua.ts'

describe('SSE useReducer, clock offset, monotonic seq dedupe, & reconnect backoff (#17 GP-01)', () => {
  test('hydrates snapshot, computes clockOffset, ignores duplicate/older seq, and applies phase.changed', () => {
    const snap = buildFakeRoomSnapshot('R327', 'classroom-r301', 'LOBBY')
    const s1 = roomStreamReducer(INITIAL_ROOM_STREAM_STATE, {
      type: 'event',
      receivedAtMs: snap.serverNow - 250,
      event: {
        type: 'room.snapshot',
        roomCode: 'R327',
        seq: 1,
        serverNow: snap.serverNow,
        snapshot: snap,
      },
    })
    expect(s1.status).toBe('connected')
    expect(s1.lastSeq).toBe(1)
    expect(s1.clockOffsetMs).toBe(250)

    // Duplicate seq=1 is dropped
    const dup = roomStreamReducer(s1, {
      type: 'event',
      receivedAtMs: snap.serverNow,
      event: buildFakePhaseEvent('R327', 1, 'EYECATCH'),
    })
    expect(dup.snapshot?.phase).toBe('LOBBY')

    // Monotonic seq=2 advances cleanly
    const s2 = roomStreamReducer(s1, {
      type: 'event',
      receivedAtMs: snap.serverNow,
      event: buildFakePhaseEvent('R327', 2, 'SHOWTIME'),
    })
    expect(s2.lastSeq).toBe(2)
    expect(s2.snapshot?.phase).toBe('SHOWTIME')
    expect(s2.snapshot?.activeDefendantSeat).toBe(1)

    // Exponential backoff caps cleanly at 10s
    expect(computeReconnectDelayMs(0)).toBe(500)
    expect(computeReconnectDelayMs(1)).toBe(1000)
    expect(computeReconnectDelayMs(10)).toBe(10_000)
  })

  test('preserves challengeRound, challengeSelections, and recordingWindow across same-phase pause/extend', () => {
    const snap = buildFakeRoomSnapshot('R327', 'classroom-r301', 'CHALLENGE')
    const hydrated = roomStreamReducer(INITIAL_ROOM_STREAM_STATE, {
      type: 'event',
      receivedAtMs: snap.serverNow,
      event: {
        type: 'room.snapshot',
        roomCode: 'R327',
        seq: 10,
        serverNow: snap.serverNow,
        snapshot: {
          ...snap,
          challengeRound: 2,
          challengeSelections: [{ seat: 1, challengeId: 'c1', autoPicked: false }],
        },
      },
    })
    const extended = roomStreamReducer(hydrated, {
      type: 'event',
      receivedAtMs: snap.serverNow + 100,
      event: {
        type: 'phase.changed',
        roomCode: 'R327',
        seq: 11,
        serverNow: snap.serverNow + 100,
        phase: 'CHALLENGE',
        phaseEndsAt: snap.serverNow + 60_000,
        activeDefendantSeat: null,
      },
    })
    expect(extended.snapshot?.situationId).toBe('s1')
    const nextRound = roomStreamReducer(extended, {
      type: 'event',
      receivedAtMs: snap.serverNow + 200,
      event: {
        type: 'phase.changed',
        roomCode: 'R327',
        seq: 12,
        serverNow: snap.serverNow + 200,
        phase: 'EYECATCH',
        situationId: 's4',
        phaseEndsAt: snap.serverNow + 60_000,
        activeDefendantSeat: null,
      },
    })
    expect(nextRound.snapshot?.situationId).toBe('s4')
    expect(extended.snapshot?.challengeRound).toBe(2)
    expect(extended.snapshot?.challengeSelections).toEqual([
      { seat: 1, challengeId: 'c1', autoPicked: false },
    ])

    const showSnap = buildFakeRoomSnapshot('R327', 'classroom-r301', 'SHOWTIME')
    const recHydrated = roomStreamReducer(INITIAL_ROOM_STREAM_STATE, {
      type: 'event',
      receivedAtMs: showSnap.serverNow,
      event: {
        type: 'room.snapshot',
        roomCode: 'R327',
        seq: 20,
        serverNow: showSnap.serverNow,
        snapshot: showSnap,
      },
    })
    const recExtended = roomStreamReducer(recHydrated, {
      type: 'event',
      receivedAtMs: showSnap.serverNow + 50,
      event: {
        type: 'phase.changed',
        roomCode: 'R327',
        seq: 21,
        serverNow: showSnap.serverNow + 50,
        phase: 'SHOWTIME',
        phaseEndsAt: showSnap.serverNow + 60_000,
        activeDefendantSeat: 1,
      },
    })
    expect(recExtended.snapshot?.recordingWindow).toEqual(showSnap.recordingWindow)
  })

  test('detects LINE/Instagram/Facebook/TikTok in-app WebViews and ?fake=1 query flag', () => {
    expect(detectInAppBrowser('Mozilla/5.0 (iPhone) Mobile/15E148 Line/14.1.0')).toBe('line')
    expect(detectInAppBrowser('Mozilla/5.0 Instagram 312.0.0')).toBe('instagram')
    expect(detectInAppBrowser('Mozilla/5.0 FBAN/FBIOS')).toBe('facebook')
    expect(detectInAppBrowser('Mozilla/5.0 TikTok')).toBe('tiktok')
    expect(detectInAppBrowser('Mozilla/5.0 Safari/604.1')).toBeNull()

    expect(getInAppBrowserBannerText('line')).toContain('LINE')
    expect(getInAppBrowserBannerText(null)).toBeNull()

    expect(isFakeRoomEnabled('?fake=1&stage=dorm-night')).toBe(true)
    expect(isFakeRoomEnabled('?stage=dorm-night')).toBe(false)
  })
})

test('each speaker starts with a level meter and no leftover reactions', () => {
  const snapshot = buildFakeRoomSnapshot('R327', 'classroom-r301', 'SHOWTIME')
  const cheered = {
    ...INITIAL_ROOM_STREAM_STATE,
    lastSeq: 1,
    reactions: [{ id: 'sticker.check' as const, count: 3 }],
    snapshot: { ...snapshot, activeDefendantSeat: 1, believabilityPole: 40 },
  }
  const showtimeFor = (activeDefendantSeat: number) =>
    roomStreamReducer(cheered, {
      type: 'event',
      receivedAtMs: 0,
      event: {
        type: 'phase.changed',
        roomCode: 'R327',
        seq: 2,
        serverNow: snapshot.serverNow,
        phase: 'SHOWTIME',
        phaseEndsAt: null,
        activeDefendantSeat,
      },
    })

  expect(showtimeFor(1).reactions).toHaveLength(1)
  expect(showtimeFor(1).snapshot?.believabilityPole).toBe(40)
  expect(showtimeFor(2).reactions).toEqual([])
  expect(showtimeFor(2).snapshot?.believabilityPole).toBe(0)
})
