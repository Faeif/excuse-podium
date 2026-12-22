import {
  canTransitionPhase,
  type GameRules,
  type RoomPhase,
  type RoomSnapshot,
  type ScoreEntry,
  type SSEEvent,
} from '@ep/contracts'
import { nextSituationId } from './situations.ts'

export type FsmOptions = {
  includeTwist?: boolean
  includeChallenge?: boolean
  situationIds?: readonly string[]
}

export type HostPhaseAction =
  | { kind: 'advance'; targetPhase?: RoomPhase }
  | { kind: 'pause' }
  | { kind: 'extend'; extraSeconds: number }
  | { kind: 'close'; reason?: 'host_closed' | 'idle_timeout' | 'finished' }

export type FsmTransitionResult =
  | { ok: true; next: RoomSnapshot; event: SSEEvent; deadlineMs: number | null; noop?: boolean }
  | { ok: false; code: 'INVALID_PHASE' | 'BAD_REQUEST' }

export function phaseDurationMs(phase: RoomPhase, rules: GameRules): number | null {
  switch (phase) {
    case 'EYECATCH':
      return rules.seconds.eyecatch * 1000
    case 'SABOTAGE':
      return rules.seconds.sabotage * 1000
    case 'PREP':
      return rules.seconds.prep * 1000
    case 'TWIST':
      return rules.seconds.twist * 1000
    case 'CHALLENGE':
      return rules.seconds.challengePick * 1000
    case 'SHOWTIME':
      return rules.seconds.record * 1000
    case 'RUNOFF':
      return rules.seconds.sabotage * 1000
    case 'LOBBY':
    case 'RESULTS':
    case 'CLOSED':
      return null
  }
}

export function shouldTriggerRunoff(scores: readonly ScoreEntry[], runoffGap: number): boolean {
  const [first, second] = [...scores].sort((a, b) => b.aiScore - a.aiScore)
  if (!first || !second) return false
  return Math.abs(first.aiScore - second.aiScore) < runoffGap
}

function activeDefendantSeats(snapshot: RoomSnapshot): number[] {
  return snapshot.players
    .filter((p) => (p.role === 'defendant' || p.role === 'bot') && p.seat >= 1 && p.seat <= 16)
    .map((p) => p.seat)
    .sort((a, b) => a - b)
}

function nextShowtimeSeat(snapshot: RoomSnapshot): number | null {
  const seats = activeDefendantSeats(snapshot)
  const firstSeat = seats[0]
  if (firstSeat === undefined) return null
  if (snapshot.activeDefendantSeat === null) return firstSeat
  return seats.find((seat) => seat > (snapshot.activeDefendantSeat ?? 0)) ?? null
}

function resolveNextStep(
  snapshot: RoomSnapshot,
  opts: FsmOptions = {},
): { phase: RoomPhase; activeDefendantSeat: number | null } | null {
  const includeTwist = opts.includeTwist ?? snapshot.rules.limits.twistsPerRound > 0
  const includeChallenge = opts.includeChallenge ?? true

  switch (snapshot.phase) {
    case 'LOBBY':
      return { phase: 'EYECATCH', activeDefendantSeat: null }
    case 'EYECATCH':
      return { phase: snapshot.mode === 'solo' ? 'PREP' : 'SABOTAGE', activeDefendantSeat: null }
    case 'SABOTAGE':
      return { phase: 'PREP', activeDefendantSeat: null }
    case 'PREP':
      if (includeTwist) return { phase: 'TWIST', activeDefendantSeat: null }
      if (includeChallenge) return { phase: 'CHALLENGE', activeDefendantSeat: null }
      return { phase: 'SHOWTIME', activeDefendantSeat: activeDefendantSeats(snapshot)[0] ?? 1 }
    case 'TWIST':
      if (includeChallenge) return { phase: 'CHALLENGE', activeDefendantSeat: null }
      return { phase: 'SHOWTIME', activeDefendantSeat: activeDefendantSeats(snapshot)[0] ?? 1 }
    case 'CHALLENGE':
      return { phase: 'SHOWTIME', activeDefendantSeat: activeDefendantSeats(snapshot)[0] ?? 1 }
    case 'SHOWTIME': {
      const nextSeat = nextShowtimeSeat(snapshot)
      if (nextSeat !== null) return { phase: 'SHOWTIME', activeDefendantSeat: nextSeat }
      const needsRunoff =
        snapshot.mode !== 'solo' &&
        shouldTriggerRunoff(snapshot.scores, snapshot.rules.scoring.runoffGap)
      return { phase: needsRunoff ? 'RUNOFF' : 'RESULTS', activeDefendantSeat: null }
    }
    case 'RUNOFF':
      return { phase: 'RESULTS', activeDefendantSeat: null }
    case 'RESULTS':
      return { phase: 'LOBBY', activeDefendantSeat: null }
    case 'CLOSED':
      return null
  }
}

function commitPhase(
  snapshot: RoomSnapshot,
  targetPhase: RoomPhase,
  activeDefendantSeat: number | null,
  nowMs: number,
  opts: FsmOptions,
  readyPlayerIds?: string[],
): FsmTransitionResult {
  if (!canTransitionPhase(snapshot.phase, targetPhase)) {
    return { ok: false, code: 'INVALID_PHASE' }
  }
  const duration = phaseDurationMs(targetPhase, snapshot.rules)
  const phaseEndsAt = duration === null ? null : nowMs + duration
  const seq = snapshot.seq + 1
  const nextReady =
    targetPhase === 'PREP' || targetPhase === 'LOBBY'
      ? []
      : (readyPlayerIds ?? snapshot.readyPlayerIds)

  const situationId =
    targetPhase === 'EYECATCH' && opts.situationIds
      ? nextSituationId(opts.situationIds, snapshot.code, snapshot.situationId)
      : snapshot.situationId

  const next: RoomSnapshot = {
    ...snapshot,
    ...(situationId ? { situationId } : {}),
    phase: targetPhase,
    seq,
    serverNow: nowMs,
    phaseEndsAt,
    activeDefendantSeat,
    readyPlayerIds: nextReady,
    sabotageRound:
      snapshot.sabotageRound + Number(targetPhase === 'SABOTAGE' && snapshot.phase !== 'SABOTAGE'),
    sabotageCards:
      targetPhase === 'SABOTAGE' && snapshot.phase !== 'SABOTAGE' ? [] : snapshot.sabotageCards,
    challengeRound: snapshot.challengeRound + Number(targetPhase === 'CHALLENGE'),
    challengeSelections:
      targetPhase === 'CHALLENGE' || targetPhase === 'LOBBY' ? [] : snapshot.challengeSelections,
    recordingSeats:
      targetPhase === 'SHOWTIME' && snapshot.phase !== 'SHOWTIME'
        ? snapshot.players
            .filter(
              (player) =>
                player.role === 'defendant' &&
                player.connected &&
                player.seat >= 1 &&
                player.seat <= 16,
            )
            .map((player) => ({ seat: player.seat, status: 'recording' as const }))
        : targetPhase === 'LOBBY'
          ? []
          : snapshot.recordingSeats,
    recordingWindow:
      targetPhase === 'SHOWTIME' && snapshot.phase !== 'SHOWTIME' && phaseEndsAt !== null
        ? { id: seq, stage: 'capturing', captureEndsAt: phaseEndsAt }
        : null,
  }
  const event: SSEEvent = {
    type: 'phase.changed',
    roomCode: snapshot.code,
    seq,
    serverNow: nowMs,
    phase: targetPhase,
    ...(situationId ? { situationId } : {}),
    phaseEndsAt,
    activeDefendantSeat,
    sabotageRound: next.sabotageRound,
    recordingWindow: next.recordingWindow,
    ...(targetPhase === 'SHOWTIME' && snapshot.phase !== 'SHOWTIME'
      ? { recordingSeats: next.recordingSeats }
      : {}),
  }
  return { ok: true, next, event, deadlineMs: phaseEndsAt }
}

export function advanceOnTimeout(
  snapshot: RoomSnapshot,
  nowMs: number,
  opts: FsmOptions = {},
): FsmTransitionResult {
  if (snapshot.phase === 'CLOSED' || snapshot.phaseEndsAt === null) {
    return { ok: false, code: 'INVALID_PHASE' }
  }
  if (nowMs < snapshot.phaseEndsAt) {
    return { ok: false, code: 'INVALID_PHASE' }
  }
  if (snapshot.phase === 'SHOWTIME' && snapshot.recordingWindow) {
    const recordingWindow =
      snapshot.recordingWindow.stage === 'capturing'
        ? { ...snapshot.recordingWindow, stage: 'finalizing' as const }
        : null
    const seconds = recordingWindow
      ? (snapshot.rules.seconds.recordUpload ?? snapshot.rules.seconds.reconnect)
      : snapshot.rules.seconds.record
    const allComplete = snapshot.recordingSeats.every((item) => item.status !== 'recording')
    const phaseEndsAt = recordingWindow && allComplete ? nowMs : nowMs + seconds * 1000
    const recordingSeats = recordingWindow
      ? snapshot.recordingSeats
      : snapshot.recordingSeats.map((item) =>
          item.status === 'recording' ? { seat: item.seat, status: 'failed' as const } : item,
        )
    const next = {
      ...snapshot,
      seq: snapshot.seq + 1,
      serverNow: nowMs,
      phaseEndsAt,
      recordingWindow,
      recordingSeats,
    }
    const event: SSEEvent = {
      type: 'phase.changed',
      roomCode: snapshot.code,
      seq: next.seq,
      serverNow: nowMs,
      phase: snapshot.phase,
      phaseEndsAt,
      activeDefendantSeat: snapshot.activeDefendantSeat,
      recordingWindow,
      recordingSeats,
    }
    return { ok: true, next, event, deadlineMs: phaseEndsAt }
  }
  const step = resolveNextStep(snapshot, opts)
  if (!step) return { ok: false, code: 'INVALID_PHASE' }
  return commitPhase(snapshot, step.phase, step.activeDefendantSeat, nowMs, opts)
}

export function applyHostPhaseAction(
  snapshot: RoomSnapshot,
  action: HostPhaseAction,
  nowMs: number,
  opts: FsmOptions = {},
): FsmTransitionResult {
  if (snapshot.phase === 'CLOSED') return { ok: false, code: 'INVALID_PHASE' }

  if (snapshot.recordingWindow && action.kind !== 'close') {
    return { ok: false, code: 'INVALID_PHASE' }
  }

  if (action.kind === 'close') {
    const seq = snapshot.seq + 1
    const next: RoomSnapshot = {
      ...snapshot,
      phase: 'CLOSED',
      seq,
      serverNow: nowMs,
      phaseEndsAt: null,
      activeDefendantSeat: null,
      recordingWindow: null,
    }
    const event: SSEEvent = {
      type: 'room.closed',
      roomCode: snapshot.code,
      seq,
      serverNow: nowMs,
      reason: action.reason ?? 'host_closed',
    }
    return { ok: true, next, event, deadlineMs: null }
  }

  if (action.kind === 'pause') {
    if (phaseDurationMs(snapshot.phase, snapshot.rules) === null || snapshot.phaseEndsAt === null) {
      return { ok: false, code: 'INVALID_PHASE' }
    }
    const seq = snapshot.seq + 1
    const next: RoomSnapshot = { ...snapshot, seq, serverNow: nowMs, phaseEndsAt: null }
    const event: SSEEvent = {
      type: 'phase.changed',
      roomCode: snapshot.code,
      seq,
      serverNow: nowMs,
      phase: snapshot.phase,
      phaseEndsAt: null,
      activeDefendantSeat: snapshot.activeDefendantSeat,
    }
    return { ok: true, next, event, deadlineMs: null }
  }

  if (action.kind === 'extend') {
    if (
      !Number.isInteger(action.extraSeconds) ||
      action.extraSeconds < 1 ||
      action.extraSeconds > 120
    ) {
      return { ok: false, code: 'BAD_REQUEST' }
    }
    if (phaseDurationMs(snapshot.phase, snapshot.rules) === null) {
      return { ok: false, code: 'INVALID_PHASE' }
    }
    const base = Math.max(snapshot.phaseEndsAt ?? nowMs, nowMs)
    const phaseEndsAt = base + action.extraSeconds * 1000
    const seq = snapshot.seq + 1
    const next: RoomSnapshot = { ...snapshot, seq, serverNow: nowMs, phaseEndsAt }
    const event: SSEEvent = {
      type: 'phase.changed',
      roomCode: snapshot.code,
      seq,
      serverNow: nowMs,
      phase: snapshot.phase,
      phaseEndsAt,
      activeDefendantSeat: snapshot.activeDefendantSeat,
    }
    return { ok: true, next, event, deadlineMs: phaseEndsAt }
  }

  if (action.targetPhase) {
    let nextSeat: number | null = null
    if (action.targetPhase === 'SHOWTIME') {
      if (snapshot.phase === 'SHOWTIME') {
        nextSeat = nextShowtimeSeat(snapshot)
        if (nextSeat === null) return { ok: false, code: 'INVALID_PHASE' }
      } else {
        nextSeat = activeDefendantSeats(snapshot)[0] ?? 1
      }
    }
    return commitPhase(snapshot, action.targetPhase, nextSeat, nowMs, opts)
  }

  const step = resolveNextStep(snapshot, opts)
  if (!step) return { ok: false, code: 'INVALID_PHASE' }
  return commitPhase(snapshot, step.phase, step.activeDefendantSeat, nowMs, opts)
}

export function markDefendantReady(
  snapshot: RoomSnapshot,
  playerId: string,
  nowMs: number,
  opts: FsmOptions = {},
): FsmTransitionResult {
  const player = snapshot.players.find(
    (p) => p.id === playerId && p.role === 'defendant' && p.connected,
  )
  if (!player) return { ok: false, code: 'BAD_REQUEST' }

  const existing = snapshot.readyPlayerIds ?? []
  if (existing.includes(playerId)) {
    const noopEvent: SSEEvent = {
      type: 'player.ready',
      roomCode: snapshot.code,
      seq: snapshot.seq,
      serverNow: nowMs,
      playerId,
      readyPlayerIds: existing,
    }
    return {
      ok: true,
      next: snapshot,
      event: noopEvent,
      deadlineMs: snapshot.phaseEndsAt,
      noop: true,
    }
  }

  if (snapshot.phase !== 'PREP' || snapshot.phaseEndsAt === null || nowMs >= snapshot.phaseEndsAt) {
    return { ok: false, code: 'INVALID_PHASE' }
  }

  const readySet = new Set(existing)
  readySet.add(playerId)
  const readyPlayerIds = [...readySet]

  const activeHumans = snapshot.players.filter((p) => p.role === 'defendant' && p.connected)
  const allReady = activeHumans.length > 0 && activeHumans.every((p) => readySet.has(p.id))

  if (allReady) {
    const step = resolveNextStep(snapshot, opts)
    if (!step) return { ok: false, code: 'INVALID_PHASE' }
    return commitPhase(snapshot, step.phase, step.activeDefendantSeat, nowMs, opts, readyPlayerIds)
  }

  const seq = snapshot.seq + 1
  const next: RoomSnapshot = { ...snapshot, seq, serverNow: nowMs, readyPlayerIds }
  const event: SSEEvent = {
    type: 'player.ready',
    roomCode: snapshot.code,
    seq,
    serverNow: nowMs,
    playerId,
    readyPlayerIds,
  }
  return { ok: true, next, event, deadlineMs: snapshot.phaseEndsAt }
}
