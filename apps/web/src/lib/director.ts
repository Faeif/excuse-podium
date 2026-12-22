import type { SSEEvent } from '@ep/contracts'

type SerialCue =
  | { kind: 'phase'; event: Extract<SSEEvent, { type: 'phase.changed' }> }
  | { kind: 'score'; event: Extract<SSEEvent, { type: 'turn.scored' }> }
type ParallelCue =
  | { kind: 'card'; event: Extract<SSEEvent, { type: 'card.thrown' }> }
  | { kind: 'reaction'; event: Extract<SSEEvent, { type: 'reaction.burst' }> }

export type DirectorState = { serial: SerialCue | null; parallel: ParallelCue[] }

export class Director {
  private lastSeq = -1
  private serial: SerialCue | null = null
  private waiting: SerialCue[] = []
  private parallel: ParallelCue[] = []
  private waitingCards: ParallelCue[] = []
  private phase: string | null = null
  private recording = false
  private seat: number | null = null
  private roomCode: string | null = null

  constructor(
    private readonly onChange: (state: DirectorState) => void,
    private readonly parallelLimit = 6,
  ) {}

  reset(roomCode: string): void {
    if (this.roomCode === roomCode) return
    this.roomCode = roomCode
    this.lastSeq = -1
    this.serial = null
    this.waiting = []
    this.parallel = []
    this.waitingCards = []
    this.phase = null
    this.recording = false
    this.seat = null
    this.emit()
  }

  accept(event: SSEEvent): void {
    if (event.type === 'room.snapshot') {
      if (event.seq < this.lastSeq) return
      this.lastSeq = event.seq
      this.serial = null
      this.waiting = []
      this.parallel = []
      this.waitingCards = []
      this.phase = event.snapshot.phase
      this.recording = Boolean(event.snapshot.recordingWindow)
      this.seat = event.snapshot.activeDefendantSeat
      this.emit()
      return
    }
    if (event.seq <= this.lastSeq) return
    this.lastSeq = event.seq
    if (event.type === 'room.closed') {
      this.serial = null
      this.waiting = []
      this.parallel = []
      this.waitingCards = []
      this.phase = 'CLOSED'
      this.recording = false
      this.seat = null
      this.emit()
      return
    }
    if (event.type === 'phase.changed') {
      const prevPhase = this.phase
      const recording = Boolean(event.recordingWindow)
      const play =
        event.phase === 'EYECATCH' || event.phase === 'TWIST'
          ? event.phase !== this.phase
          : event.phase === 'SHOWTIME' &&
            !recording &&
            (event.phase !== this.phase ||
              this.recording ||
              this.seat !== event.activeDefendantSeat)
      this.phase = event.phase
      this.recording = recording
      this.seat = event.activeDefendantSeat
      if (recording) {
        const hadPending =
          this.serial !== null ||
          this.waiting.length > 0 ||
          this.parallel.length > 0 ||
          this.waitingCards.length > 0
        this.serial = null
        this.waiting = []
        this.parallel = []
        this.waitingCards = []
        if (hadPending) this.emit()
        return
      }
      if (prevPhase === 'SABOTAGE' && event.phase !== 'SABOTAGE') {
        this.waitingCards = []
        const remaining = this.parallel.filter((cue) => cue.kind !== 'card')
        if (remaining.length !== this.parallel.length) {
          this.parallel = remaining
          if (!play) this.emit()
        }
      }
      if (!play) return
      const cue: SerialCue = { kind: 'phase', event }
      if (this.serial) this.waiting.push(cue)
      else this.serial = cue
      this.emit()
      return
    }
    if (event.type === 'turn.scored') {
      const cue: SerialCue = { kind: 'score', event }
      if (this.serial) this.waiting.push(cue)
      else this.serial = cue
      this.emit()
      return
    }
    if (event.type === 'card.thrown') {
      if (this.parallel.length >= this.parallelLimit) {
        const reaction = this.parallel.findIndex((cue) => cue.kind === 'reaction')
        if (reaction >= 0) this.parallel.splice(reaction, 1)
        else {
          this.waitingCards.push({ kind: 'card', event })
          return
        }
      }
      this.parallel.push({ kind: 'card', event })
    } else if (event.type === 'reaction.burst') {
      if (this.parallel.length >= this.parallelLimit) return
      this.parallel.push({ kind: 'reaction', event })
    } else return
    this.emit()
  }

  finishSerial(seq: number): void {
    if (this.serial?.event.seq !== seq) return
    this.serial = this.waiting.shift() ?? null
    this.emit()
  }

  finishParallel(seq: number): void {
    if (!this.parallel.some((cue) => cue.event.seq === seq)) return
    this.parallel = this.parallel.filter((cue) => cue.event.seq !== seq)
    const next = this.waitingCards.shift()
    if (next) this.parallel.push(next)
    this.emit()
  }

  private emit(): void {
    this.onChange({ serial: this.serial, parallel: [...this.parallel] })
  }
}
