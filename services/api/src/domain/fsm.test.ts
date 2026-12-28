import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  ALLOWED_PHASE_TRANSITIONS,
  GameRules,
  ROOM_PHASES,
  type RoomPhase,
  type RoomSnapshot,
} from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import {
  advanceOnTimeout,
  applyHostPhaseAction,
  markDefendantReady,
  phaseDurationMs,
  shouldTriggerRunoff,
} from './fsm.ts'
import { signPlayerToken, verifyPlayerToken } from './roomToken.ts'

const rulesPath = resolve(
  fileURLToPath(new URL('../../../../packages/scenarios/rules.json', import.meta.url)),
)
const rules = GameRules.parse(JSON.parse(readFileSync(rulesPath, 'utf8')))

function makeSnapshot(overrides: Partial<RoomSnapshot> = {}): RoomSnapshot {
  return {
    code: 'R327',
    mode: 'party',
    locale: 'th',
    stageId: 'classroom-r301',
    phase: 'LOBBY',
    seq: 1,
    serverNow: 1_767_580_000_000,
    phaseEndsAt: null,
    players: [
      { id: 'host-1', seat: 0, role: 'host', displayName: 'โฮสต์', connected: true },
      { id: 'def-1', seat: 1, role: 'defendant', displayName: 'บีม', connected: true },
      { id: 'def-2', seat: 2, role: 'defendant', displayName: 'นนท์', connected: true },
      { id: 'jury-1', seat: 3, role: 'jury', displayName: 'มิ้นท์', connected: true },
    ],
    activeDefendantSeat: null,
    readyPlayerIds: [],
    sabotageRound: 0,
    challengeRound: 0,
    challengeSelections: [],
    believabilityPole: 0,
    sabotageCards: [],
    scores: [],
    episodeRun: null,
    rules,
    ...overrides,
    recordingSeats: overrides.recordingSeats ?? [],
  }
}

describe('pure FSM transitions & rules.json durations', () => {
  test('a round whose only step is skipped still reaches the stage', () => {
    const reveal = makeSnapshot({
      phase: 'EYECATCH',
      mode: 'solo',
      rules: { ...rules, flow: ['SABOTAGE'] },
    })
    const result = applyHostPhaseAction(reveal, { kind: 'advance' }, 1_767_580_000_000)
    expect(result.ok && result.next.phase).toBe('SHOWTIME')
  })

  test('small groups skip the steps nobody could take part in', () => {
    const [host, first, second, jury] = makeSnapshot().players
    if (!host || !first || !second || !jury) throw new Error('missing fixture players')
    const after = (phase: 'EYECATCH' | 'SHOWTIME', players: RoomSnapshot['players']) => {
      const tied = [first, second].map(({ id }) => ({
        playerId: id,
        aiScore: 600,
        crowdScore: 0,
        totalScore: 600,
        mysteryHidden: false,
        titles: [],
      }))
      const room = makeSnapshot({ phase, players, scores: tied, activeDefendantSeat: 2 })
      const result = applyHostPhaseAction(room, { kind: 'advance' }, 1_767_580_000_000)
      return result.ok && result.next.phase
    }

    expect(after('EYECATCH', [host, first])).toBe('CHALLENGE')
    expect(after('EYECATCH', [host, first, second])).toBe('SABOTAGE')
    expect(after('EYECATCH', [host, first, jury])).toBe('SABOTAGE')
    expect(after('SHOWTIME', [host, first, second])).toBe('RESULTS')
    expect(after('SHOWTIME', [host, first, second, jury])).toBe('RUNOFF')
  })

  test('a show cannot start until a defendant is in the room', () => {
    const start = (players: RoomSnapshot['players']) =>
      applyHostPhaseAction(makeSnapshot({ players }), { kind: 'advance' }, 1_767_580_000_000)
    const [host, defendant, , jury] = makeSnapshot().players
    if (!host || !defendant || !jury) throw new Error('missing fixture players')

    expect(start([host])).toEqual({ ok: false, code: 'INVALID_PHASE' })
    expect(start([host, jury])).toEqual({ ok: false, code: 'INVALID_PHASE' })
    expect(start([host, { ...defendant, connected: false }])).toEqual({
      ok: false,
      code: 'INVALID_PHASE',
    })
    expect(start([host, defendant]).ok).toBe(true)
  })

  test('walks full happy-path loop using rules.json durations and seats 1..N', () => {
    const t0 = 1_767_580_000_000
    let snap = makeSnapshot({
      rules: { ...rules, turnOrder: 'together' },
      phase: 'LOBBY',
      serverNow: t0,
    })

    // Host starts game from LOBBY -> EYECATCH (3s)
    const r1 = applyHostPhaseAction(snap, { kind: 'advance' }, t0)
    expect(r1.ok).toBe(true)
    if (!r1.ok) return
    expect(r1.next.phase).toBe('EYECATCH')
    expect(r1.deadlineMs).toBe(t0 + rules.seconds.eyecatch * 1000)
    snap = r1.next

    // Timeout before deadline is rejected
    expect(advanceOnTimeout(snap, (snap.phaseEndsAt ?? 0) - 1)).toEqual({
      ok: false,
      code: 'INVALID_PHASE',
    })

    // EYECATCH -> SABOTAGE -> CHALLENGE -> PREP -> TWIST -> SHOWTIME[1] -> SHOWTIME[2] -> RUNOFF -> RESULTS
    const expectedOrder: Array<{ phase: RoomPhase; seat: number | null }> = [
      { phase: 'SABOTAGE', seat: null },
      { phase: 'CHALLENGE', seat: null },
      { phase: 'PREP', seat: null },
      { phase: 'TWIST', seat: null },
      { phase: 'SHOWTIME', seat: 1 },
      { phase: 'SHOWTIME', seat: 1 },
      { phase: 'SHOWTIME', seat: 1 },
      { phase: 'SHOWTIME', seat: 2 },
      { phase: 'RUNOFF', seat: null },
      { phase: 'RESULTS', seat: null },
    ]

    for (const step of expectedOrder) {
      if (snap.phase === 'SHOWTIME' && snap.activeDefendantSeat === 2) {
        snap = {
          ...snap,
          scores: [
            {
              playerId: 'def-1',
              aiScore: 810,
              crowdScore: 700,
              totalScore: 794,
              mysteryHidden: false,
              titles: [],
            },
            {
              playerId: 'def-2',
              aiScore: 800,
              crowdScore: 750,
              totalScore: 793,
              mysteryHidden: false,
              titles: [],
            },
          ],
        }
      }
      const res = advanceOnTimeout(snap, snap.phaseEndsAt ?? t0)
      expect(res.ok).toBe(true)
      if (!res.ok) return
      expect(res.next.phase).toBe(step.phase)
      expect(res.next.activeDefendantSeat).toBe(step.seat)
      expect(res.next.seq).toBe(snap.seq + 1)
      if (snap.phase !== 'SHOWTIME' && step.phase === 'SHOWTIME') {
        expect(res.next.recordingSeats).toEqual([
          { seat: 1, status: 'recording' },
          { seat: 2, status: 'recording' },
        ])
      }
      snap = res.next
    }

    expect(phaseDurationMs('RESULTS', rules)).toBeNull()
    expect(shouldTriggerRunoff(snap.scores, rules.scoring.runoffGap)).toBe(true)
  })

  test('validates every allowed and disallowed transition pair in ALLOWED_PHASE_TRANSITIONS', () => {
    const now = 1_767_580_100_000
    for (const from of ROOM_PHASES) {
      const allowed = ALLOWED_PHASE_TRANSITIONS[from]
      for (const to of ROOM_PHASES) {
        const res = applyHostPhaseAction(
          makeSnapshot({ phase: from, activeDefendantSeat: from === 'SHOWTIME' ? 1 : null }),
          { kind: 'advance', targetPhase: to },
          now,
        )
        expect(res.ok).toBe(allowed.includes(to))
      }
    }
  })

  test('supports host pause, extend, and close actions and rejects untimed pause/extend', () => {
    const t0 = 1_767_580_000_000
    const lobby = makeSnapshot({ phase: 'LOBBY', phaseEndsAt: null })
    expect(applyHostPhaseAction(lobby, { kind: 'pause' }, t0)).toEqual({
      ok: false,
      code: 'INVALID_PHASE',
    })
    expect(applyHostPhaseAction(lobby, { kind: 'extend', extraSeconds: 15 }, t0)).toEqual({
      ok: false,
      code: 'INVALID_PHASE',
    })

    const prep = makeSnapshot({ phase: 'PREP', phaseEndsAt: t0 + 30_000 })

    const paused = applyHostPhaseAction(prep, { kind: 'pause' }, t0 + 5_000)
    expect(paused.ok && paused.next.phaseEndsAt === null).toBe(true)

    const extended = applyHostPhaseAction(prep, { kind: 'extend', extraSeconds: 15 }, t0 + 5_000)
    expect(extended.ok && extended.next.phaseEndsAt === t0 + 45_000).toBe(true)

    const badExtend = applyHostPhaseAction(prep, { kind: 'extend', extraSeconds: 999 }, t0)
    expect(badExtend).toEqual({ ok: false, code: 'BAD_REQUEST' })

    // Explicit targetPhase SHOWTIME on last seat does not wrap back to seat 1
    const lastShowtime = makeSnapshot({ phase: 'SHOWTIME', activeDefendantSeat: 2 })
    expect(
      applyHostPhaseAction(lastShowtime, { kind: 'advance', targetPhase: 'SHOWTIME' }, t0),
    ).toEqual({ ok: false, code: 'INVALID_PHASE' })

    const closed = applyHostPhaseAction(prep, { kind: 'close', reason: 'host_closed' }, t0)
    expect(closed.ok && closed.next.phase === 'CLOSED' && closed.event.type === 'room.closed').toBe(
      true,
    )
  })

  test('transitions simultaneous capture to upload finalization before advancing seats', () => {
    const deadline = 1_767_580_030_000
    const capture = makeSnapshot({
      phase: 'SHOWTIME',
      phaseEndsAt: deadline,
      activeDefendantSeat: 1,
      recordingWindow: { id: 3, stage: 'capturing', captureEndsAt: deadline },
      recordingSeats: [{ seat: 1, status: 'recording' }],
    })
    const result = advanceOnTimeout(capture, deadline)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.next.activeDefendantSeat).toBe(1)
    expect(result.next.recordingWindow?.stage).toBe('finalizing')
    expect(result.next.phaseEndsAt).toBe(
      deadline + (rules.seconds.recordUpload ?? rules.seconds.reconnect) * 1000,
    )
  })

  test('a finished speech gets its own time for the verdict, not the recording time', () => {
    const now = 1_767_580_030_000
    const heard = makeSnapshot({
      phase: 'SHOWTIME',
      phaseEndsAt: now,
      activeDefendantSeat: 1,
      recordingWindow: { id: 3, stage: 'finalizing', captureEndsAt: now },
      recordingSeats: [{ seat: 1, status: 'uploaded' }],
      rules: { ...rules, seconds: { ...rules.seconds, record: 15, verdict: 22 } },
    })
    const result = advanceOnTimeout(heard, now)
    if (!result.ok) throw new Error(result.code)
    expect(result.next.recordingWindow).toBeNull()
    expect(result.next.phaseEndsAt).toBe(now + 22_000)
  })

  test('one at a time: the mic opens again for the next connected speaker after each verdict', () => {
    const now = 1_767_580_000_000
    const show = makeSnapshot({
      phase: 'SHOWTIME',
      phaseEndsAt: now,
      activeDefendantSeat: 1,
      recordingWindow: null,
      recordingSeats: [{ seat: 1, status: 'uploaded' }],
      rules: { ...rules, turnOrder: 'oneByOne' },
      players: [
        { id: 'def-1', seat: 1, role: 'defendant', displayName: 'บีม', connected: true },
        { id: 'def-2', seat: 2, role: 'defendant', displayName: 'นนท์', connected: false },
        { id: 'def-3', seat: 3, role: 'defendant', displayName: 'ฟ้า', connected: true },
      ],
    })
    const second = advanceOnTimeout(show, now)
    if (!second.ok) throw new Error(second.code)
    expect(second.next).toMatchObject({
      phase: 'SHOWTIME',
      activeDefendantSeat: 3,
      recordingSeats: [{ seat: 3, status: 'recording' }],
      recordingWindow: { stage: 'capturing' },
    })
    expect(second.event).toMatchObject({ recordingSeats: [{ seat: 3, status: 'recording' }] })

    const last = advanceOnTimeout({ ...second.next, recordingWindow: null, phaseEndsAt: now }, now)
    expect(last.ok && last.next.phase).toBe('RESULTS')
  })

  test('together: every speaker records in one window and only verdicts follow', () => {
    const now = 1_767_580_000_000
    const together = { ...rules, turnOrder: 'together' as const }
    const prep = makeSnapshot({ phase: 'PREP', rules: { ...together, flow: ['PREP'] } })
    const show = applyHostPhaseAction(prep, { kind: 'advance' }, now)
    if (!show.ok) throw new Error(show.code)
    expect(show.next.recordingSeats.map(({ seat }) => seat)).toEqual([1, 2])
    const next = advanceOnTimeout({ ...show.next, recordingWindow: null, phaseEndsAt: now }, now)
    expect(next.ok && next.next).toMatchObject({ activeDefendantSeat: 2, recordingWindow: null })
  })

  test('does not wait for uploads when no seats are eligible', () => {
    const deadline = 1_767_580_030_000
    const capture = makeSnapshot({
      phase: 'SHOWTIME',
      phaseEndsAt: deadline,
      activeDefendantSeat: 1,
      recordingWindow: { id: 3, stage: 'capturing', captureEndsAt: deadline },
      recordingSeats: [],
    })
    const result = advanceOnTimeout(capture, deadline)
    expect(result.ok && result.next.phaseEndsAt).toBe(deadline)
  })

  test('starts a fresh sabotage round and retains its identity across pause and extend', () => {
    const now = 1_767_580_000_000
    const previous = makeSnapshot({
      phase: 'EYECATCH',
      sabotageRound: 2,
      sabotageCards: [
        { id: 'old', kind: 'banned', word: 'ลืม', targetSeat: 1, thrownByPlayerId: 'jury-1' },
      ],
    })
    const entered = applyHostPhaseAction(previous, { kind: 'advance' }, now)
    expect(entered.ok).toBe(true)
    if (!entered.ok) return
    expect(entered.next.sabotageRound).toBe(3)
    expect(entered.next.sabotageCards).toEqual([])
    const paused = applyHostPhaseAction(entered.next, { kind: 'pause' }, now + 1)
    expect(paused.ok && paused.next.sabotageRound).toBe(3)
    if (!paused.ok) return
    const extended = applyHostPhaseAction(paused.next, { kind: 'extend', extraSeconds: 5 }, now + 2)
    expect(extended.ok && extended.next.sabotageRound).toBe(3)
  })

  test('picks the round situation when the show starts and keeps it until the next round', () => {
    const opts = { situationIds: ['s1', 's2', 's3'] }
    const start = applyHostPhaseAction(makeSnapshot(), { kind: 'advance' }, 1_000, opts)
    if (!start.ok) throw new Error('expected ok')
    expect(opts.situationIds).toContain(start.next.situationId)
    expect(start.event).toMatchObject({ situationId: start.next.situationId })

    const later = applyHostPhaseAction(start.next, { kind: 'advance' }, 2_000, opts)
    if (!later.ok) throw new Error('expected ok')
    expect(later.next.situationId).toBe(start.next.situationId)

    const again = applyHostPhaseAction(
      { ...start.next, phase: 'LOBBY', phaseEndsAt: null },
      { kind: 'advance' },
      3_000,
      opts,
    )
    if (!again.ok) throw new Error('expected ok')
    expect(again.next.situationId).not.toBe(start.next.situationId)
  })

  test.each([
    { name: 'reordered', flow: ['PREP', 'SABOTAGE'] as const, mode: 'party' as const },
    { name: 'shortened', flow: ['CHALLENGE'] as const, mode: 'party' as const },
    { name: 'solo skips sabotage', flow: ['SABOTAGE', 'TWIST'] as const, mode: 'solo' as const },
  ])('follows the room flow: $name', ({ flow, mode }) => {
    let snap = makeSnapshot({ mode, rules: { ...rules, flow: [...flow] } })
    const visited: RoomPhase[] = []
    while (snap.phase !== 'SHOWTIME') {
      const step = applyHostPhaseAction(snap, { kind: 'advance' }, 1_000)
      if (!step.ok) throw new Error('expected ok')
      snap = step.next
      visited.push(snap.phase)
    }
    const played = flow.filter((step) => mode !== 'solo' || step !== 'SABOTAGE')
    expect(visited).toEqual(['EYECATCH', ...played, 'SHOWTIME'])
  })

  test.each([
    { name: 'twists are off', flow: rules.flow, twistsPerRound: 0, picked: false },
    { name: 'the flow has no twist', flow: ['PREP'] as const, twistsPerRound: 1, picked: false },
    { name: 'the round plays a twist', flow: rules.flow, twistsPerRound: 1, picked: true },
  ])('judges only hear a twist players saw: $name', ({ flow, twistsPerRound, picked }) => {
    const limits = { ...rules.limits, twistsPerRound }
    const snap = makeSnapshot({ rules: { ...rules, flow: [...flow], limits } })
    const start = applyHostPhaseAction(snap, { kind: 'advance' }, 1_000, { twistIds: ['t01'] })
    if (!start.ok) throw new Error('expected ok')
    expect(start.next.twistId).toBe(picked ? 't01' : undefined)
  })

  test('rejects a new ready submission at the prep deadline', () => {
    const deadline = 1_767_580_030_000
    const prep = makeSnapshot({ phase: 'PREP', phaseEndsAt: deadline })
    expect(markDefendantReady(prep, 'def-1', deadline)).toEqual({
      ok: false,
      code: 'INVALID_PHASE',
    })
  })

  test('PREP Ready-Skip deduplicates repeat ready taps and advances once all connected defendants are ready', () => {
    const t0 = 1_767_580_000_000
    const prep = makeSnapshot({ phase: 'PREP', phaseEndsAt: t0 + 30_000 })

    // Jury cannot mark defendant ready
    expect(markDefendantReady(prep, 'jury-1', t0 + 1_000)).toEqual({
      ok: false,
      code: 'BAD_REQUEST',
    })

    // First defendant ready -> stays in PREP and emits player.ready event
    const first = markDefendantReady(prep, 'def-1', t0 + 2_000)
    expect(first.ok).toBe(true)
    if (!first.ok) return
    expect(first.next.phase).toBe('PREP')
    expect(first.next.readyPlayerIds).toEqual(['def-1'])
    expect(first.next.phaseEndsAt).toBe(t0 + 30_000)
    expect(first.event).toMatchObject({
      type: 'player.ready',
      playerId: 'def-1',
      readyPlayerIds: ['def-1'],
    })

    // Duplicate tap from def-1 is a no-op (does not spin seq)
    const dup = markDefendantReady(first.next, 'def-1', t0 + 2_500)
    expect(dup.ok && dup.noop === true && dup.next.seq === first.next.seq).toBe(true)

    // Second (final) defendant ready -> immediately skips PREP -> TWIST via phase.changed
    const second = markDefendantReady(first.next, 'def-2', t0 + 3_000)
    expect(second.ok).toBe(true)
    if (!second.ok) return
    expect(second.next.phase).toBe('TWIST')
    expect(second.next.readyPlayerIds).toEqual(['def-1', 'def-2'])
    expect(second.event).toMatchObject({ type: 'phase.changed', phase: 'TWIST' })
    expect(second.deadlineMs).toBe(t0 + 3_000 + rules.seconds.twist * 1000)
  })
})

describe('Shared roomToken HMAC signing & verification', () => {
  test('signs, verifies, and rejects tampered or expired tokens using Unix seconds', () => {
    const secret = 's'.repeat(32)
    const nowSec = Math.floor(Date.now() / 1000)
    const token = signPlayerToken(
      { roomCode: 'R327', playerId: 'def-1', seat: 1, role: 'defendant', exp: nowSec + 60 },
      secret,
    )

    expect(verifyPlayerToken(token, secret, nowSec + 1)).toMatchObject({
      roomCode: 'R327',
      playerId: 'def-1',
      seat: 1,
      role: 'defendant',
    })
    expect(verifyPlayerToken(token, secret, nowSec + 61)).toBeNull()
    expect(verifyPlayerToken(`${token}x`, secret, nowSec)).toBeNull()
    expect(verifyPlayerToken(token, 'x'.repeat(32), nowSec)).toBeNull()
  })
})
