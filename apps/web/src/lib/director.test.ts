import { SSEEvent } from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import fixture from '../../../../packages/contracts/fixtures/sse-events.valid.json' with {
  type: 'json',
}
import { Director, type DirectorState } from './director.ts'

const phase = (seq: number, value: 'EYECATCH' | 'TWIST' | 'SHOWTIME'): SSEEvent => ({
  type: 'phase.changed',
  roomCode: 'R327',
  seq,
  serverNow: seq,
  phase: value,
  phaseEndsAt: null,
  activeDefendantSeat: null,
})
const reaction = (seq: number): SSEEvent => ({
  type: 'reaction.burst',
  roomCode: 'R327',
  seq,
  serverNow: seq,
  stickerId: 'sticker.cap',
  count: 1,
  poleDelta: 0,
})
const card = (seq: number): SSEEvent => ({
  type: 'card.thrown',
  roomCode: 'R327',
  seq,
  serverNow: seq,
  reassigned: false,
  card: { id: String(seq), kind: 'must', word: 'ทดสอบ', targetSeat: 1, thrownByPlayerId: 'jury' },
})

describe('Director', () => {
  test('plays serial cues in order without overlap or duplicate events', () => {
    let view: DirectorState = { serial: null, parallel: [] }
    const director = new Director((next) => {
      view = next
    })
    director.accept(phase(1, 'EYECATCH'))
    director.accept(phase(2, 'TWIST'))
    director.accept(phase(2, 'TWIST'))
    director.accept(phase(3, 'SHOWTIME'))
    expect(view.serial?.event.seq).toBe(1)
    director.finishSerial(1)
    expect(view.serial?.event.seq).toBe(2)
    director.finishSerial(2)
    expect(view.serial?.event.seq).toBe(3)
    director.finishSerial(3)
    expect(view.serial).toBeNull()
  })

  test('bounds parallel cues and lets serial cues through when full', () => {
    let view: DirectorState = { serial: null, parallel: [] }
    const director = new Director((next) => {
      view = next
    }, 2)
    director.accept(reaction(1))
    director.accept(reaction(2))
    director.accept(reaction(3))
    director.accept(phase(4, 'TWIST'))
    expect(view.parallel.map((cue) => cue.event.seq)).toEqual([1, 2])
    expect(view.serial?.event.seq).toBe(4)
    director.finishParallel(1)
    director.accept(reaction(5))
    expect(view.parallel.map((cue) => cue.event.seq)).toEqual([2, 5])
  })

  test('prioritizes cards over reactions and queues cards when all slots are occupied', () => {
    let view: DirectorState = { serial: null, parallel: [] }
    const director = new Director((next) => {
      view = next
    }, 1)
    director.accept(reaction(1))
    director.accept(card(2))
    director.accept(card(3))
    director.accept(reaction(4))
    expect(view.parallel.map((cue) => cue.event.seq)).toEqual([2])
    director.finishParallel(2)
    expect(view.parallel.map((cue) => cue.event.seq)).toEqual([3])
  })

  test('does not replay old cues on reconnect and ignores capture and finalizing changes', () => {
    let view: DirectorState = { serial: null, parallel: [] }
    const director = new Director((next) => {
      view = next
    })
    const snapshot = SSEEvent.parse(fixture[0])
    if (snapshot.type !== 'room.snapshot') throw new Error('fixture missing snapshot')
    director.accept(phase(1, 'EYECATCH'))
    director.accept({ ...snapshot, seq: 5 })
    expect(view.serial).toBeNull()
    director.accept(phase(4, 'TWIST'))
    expect(view.serial).toBeNull()
    const base = phase(6, 'SHOWTIME')
    if (base.type !== 'phase.changed') throw new Error('fixture missing phase')
    director.accept({
      ...base,
      activeDefendantSeat: 1,
      recordingWindow: { id: 6, stage: 'capturing', captureEndsAt: 10 },
    })
    director.accept({
      ...base,
      seq: 7,
      activeDefendantSeat: 1,
      recordingWindow: { id: 6, stage: 'finalizing', captureEndsAt: 10 },
    })
    expect(view.serial).toBeNull()
    director.accept({ ...base, seq: 8, activeDefendantSeat: 1, recordingWindow: null })
    expect(view.serial?.event.seq).toBe(8)
  })

  test('queues turn.scored as a serial score reveal', () => {
    let view: DirectorState = { serial: null, parallel: [] }
    const director = new Director((next) => {
      view = next
    })
    const scored = fixture
      .map((item) => SSEEvent.parse(item))
      .find((event) => event.type === 'turn.scored')
    if (!scored) throw new Error('fixture missing scored event')
    director.accept(phase(1, 'EYECATCH'))
    director.accept({ ...scored, seq: 2 })
    expect(view.serial?.kind).toBe('phase')
    director.finishSerial(1)
    expect(view.serial?.kind).toBe('score')
  })

  test('clears pending serial and parallel cues when entering recording or room.closed', () => {
    let view: DirectorState = { serial: null, parallel: [] }
    const director = new Director((next) => {
      view = next
    }, 1)
    director.accept(phase(1, 'EYECATCH'))
    director.accept(card(2))
    director.accept(card(3))
    expect(view.serial?.event.seq).toBe(1)
    expect(view.parallel.map((cue) => cue.event.seq)).toEqual([2])

    const showtime = phase(4, 'SHOWTIME')
    if (showtime.type !== 'phase.changed') throw new Error('expected phase')
    director.accept({
      ...showtime,
      activeDefendantSeat: 1,
      recordingWindow: { id: 4, stage: 'capturing', captureEndsAt: 100 },
    })
    expect(view.serial).toBeNull()
    expect(view.parallel).toEqual([])

    director.accept(phase(5, 'TWIST'))
    expect(view.serial?.event.seq).toBe(5)
    director.accept({
      type: 'room.closed',
      roomCode: 'R327',
      seq: 6,
      serverNow: 6,
      reason: 'host_closed',
    })
    expect(view.serial).toBeNull()
    expect(view.parallel).toEqual([])
  })
})
