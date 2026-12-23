import {
  canTransitionPhase,
  type FlowStep,
  type GameRules,
  type Player,
  type RoomPhase,
  type RoomSnapshot,
  type ScoreEntry,
  type SSEEvent,
} from '@ep/contracts'
import { nextWithoutRepeat } from './situations.ts'
import { rotateSpeakers } from './speakers.ts'

export type FsmOptions = {
  situationIds?: readonly string[]
  twistIds?: readonly string[]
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
  const [first, second] = [...scores].sort((a, b) => b.totalScore - a.totalScore)
  if (!first || !second) return false
  return first.totalScore - second.totalScore < runoffGap
}

function canRecord(player: Player): boolean {
  return player.role === 'defendant' && player.connected && player.seat >= 1 && player.seat <= 16
}

/** One by one, a seat nobody can speak from would only stall the show. */
function activeDefendantSeats(snapshot: RoomSnapshot): number[] {
  if (snapshot.rules.turnOrder === 'oneByOne') {
    return snapshot.players
      .filter(canRecord)
      .map((player) => player.seat)
      .sort((a, b) => a - b)
  }
  return snapshot.players
    .filter((p) => (p.role === 'defendant' || p.role === 'bot') && p.seat >= 1 && p.seat <= 16)
    .map((p) => p.seat)
    .sort((a, b) => a - b)
}

function hasConnectedDefendant(snapshot: RoomSnapshot): boolean {
  return snapshot.players.some((player) => player.role === 'defendant' && player.connected)
}

function hasConnectedJury(snapshot: RoomSnapshot): boolean {
  return snapshot.players.some((player) => player.role === 'jury' && player.connected)
}

/** Without an audience the speakers sabotage each other, which takes two of them. */
function canAnyoneSabotage(snapshot: RoomSnapshot): boolean {
  return hasConnectedJury(snapshot) || snapshot.players.filter(canRecord).length > 1
}

function nextShowtimeSeat(snapshot: RoomSnapshot): number | null {
  const seats = activeDefendantSeats(snapshot)
  const firstSeat = seats[0]
  if (firstSeat === undefined) return null
  if (snapshot.activeDefendantSeat === null) return firstSeat
  return seats.find((seat) => seat > (snapshot.activeDefendantSeat ?? 0)) ?? null
}

function isStepPlayed(step: FlowStep, snapshot: RoomSnapshot): boolean {
  if (step === 'SABOTAGE') return snapshot.mode !== 'solo' && canAnyoneSabotage(snapshot)
  if (step === 'TWIST') return snapshot.rules.limits.twistsPerRound > 0
  return true
}

function nextFlowStep(snapshot: RoomSnapshot): FlowStep | null {
  const { flow } = snapshot.rules
  const from = (flow as readonly RoomPhase[]).indexOf(snapshot.phase) + 1
  return flow.slice(from).find((step) => isStepPlayed(step, snapshot)) ?? null
}

function resolveNextStep(
  snapshot: RoomSnapshot,
): { phase: RoomPhase; activeDefendantSeat: number | null } | null {
  switch (snapshot.phase) {
    case 'LOBBY':
      return { phase: 'EYECATCH', activeDefendantSeat: null }
    case 'EYECATCH':
    case 'SABOTAGE':
    case 'CHALLENGE':
    case 'PREP':
    case 'TWIST': {
      const step = nextFlowStep(snapshot)
      if (step) return { phase: step, activeDefendantSeat: null }
      return { phase: 'SHOWTIME', activeDefendantSeat: activeDefendantSeats(snapshot)[0] ?? 1 }
    }
    case 'SHOWTIME': {
      const nextSeat = nextShowtimeSeat(snapshot)
      if (nextSeat !== null) return { phase: 'SHOWTIME', activeDefendantSeat: nextSeat }
      const needsRunoff =
        snapshot.mode !== 'solo' &&
        hasConnectedJury(snapshot) &&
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
  if (
    snapshot.phase === 'LOBBY' &&
    targetPhase === 'EYECATCH' &&
    !hasConnectedDefendant(snapshot)
  ) {
    return { ok: false, code: 'INVALID_PHASE' }
  }
  const duration = phaseDurationMs(targetPhase, snapshot.rules)
  const phaseEndsAt = duration === null ? null : nowMs + duration
  const seq = snapshot.seq + 1
  const nextReady =
    targetPhase === 'PREP' || targetPhase === 'LOBBY'
      ? []
      : (readyPlayerIds ?? snapshot.readyPlayerIds)

  const isNewRound = targetPhase === 'EYECATCH'
  const situationId =
    isNewRound && opts.situationIds
      ? nextWithoutRepeat(opts.situationIds, snapshot.code, snapshot.situationId)
      : snapshot.situationId
  const hasTwist = snapshot.rules.flow.includes('TWIST') && isStepPlayed('TWIST', snapshot)
  const twistId =
    isNewRound && hasTwist && opts.twistIds
      ? nextWithoutRepeat(opts.twistIds, snapshot.code, snapshot.twistId)
      : snapshot.twistId
  const roundContent = { ...(situationId && { situationId }), ...(twistId && { twistId }) }

  const oneByOne = snapshot.rules.turnOrder === 'oneByOne'
  const opensMic = targetPhase === 'SHOWTIME' && (oneByOne || snapshot.phase !== 'SHOWTIME')

  const next: RoomSnapshot = {
    ...snapshot,
    ...roundContent,
    ...(snapshot.phase === 'RESULTS' &&
      targetPhase === 'LOBBY' && { players: rotateSpeakers(snapshot), scores: [] }),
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
    recordingSeats: opensMic
      ? snapshot.players
          .filter(
            (player) => canRecord(player) && (!oneByOne || player.seat === activeDefendantSeat),
          )
          .map((player) => ({ seat: player.seat, status: 'recording' as const }))
      : targetPhase === 'LOBBY'
        ? []
        : snapshot.recordingSeats,
    recordingWindow:
      opensMic && phaseEndsAt !== null
        ? { id: seq, stage: 'capturing', captureEndsAt: phaseEndsAt }
        : null,
  }
  const event: SSEEvent = {
    type: 'phase.changed',
    roomCode: snapshot.code,
    seq,
    serverNow: nowMs,
    phase: targetPhase,
    ...roundContent,
    phaseEndsAt,
    activeDefendantSeat,
    sabotageRound: next.sabotageRound,
    recordingWindow: next.recordingWindow,
    ...(opensMic && { recordingSeats: next.recordingSeats }),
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
      : (snapshot.rules.seconds.verdict ?? snapshot.rules.seconds.record)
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
  const step = resolveNextStep(snapshot)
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

  const step = resolveNextStep(snapshot)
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
    const step = resolveNextStep(snapshot)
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
