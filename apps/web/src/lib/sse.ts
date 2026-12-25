import type { AssetId } from '@ep/assets'
import { type RoomSnapshot, type ScoreEntry, SSEEvent, type TurnResponse } from '@ep/contracts'
import { useEffect, useReducer, useRef } from 'react'
import i18n from '../app/i18n.ts'
import { keepSayingHere } from './stillHere.ts'

export type StreamConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'closed'

export interface RoomComment {
  seq: number
  displayName: string
  text: string
}

const COMMENTS_ON_SCREEN = 7

export interface RoomStreamState {
  status: StreamConnectionStatus
  snapshot: RoomSnapshot | null
  lastSeq: number
  clockOffsetMs: number
  lastTurnResult: TurnResponse | null
  turnResultsBySeat: Record<number, TurnResponse>
  voteTalliesBySeat: Record<string, { capCount: number; savedCount: number }>
  reactions: Array<{ id: AssetId; count: number }>
  comments: RoomComment[]
  error: string | null
}

export type RoomStreamAction =
  | { type: 'status'; status: StreamConnectionStatus; error?: string | null }
  | { type: 'event'; event: SSEEvent; receivedAtMs: number }
  | { type: 'reset' }

export const INITIAL_ROOM_STREAM_STATE: RoomStreamState = {
  status: 'idle',
  snapshot: null,
  lastSeq: 0,
  clockOffsetMs: 0,
  lastTurnResult: null,
  turnResultsBySeat: {},
  voteTalliesBySeat: {},
  reactions: [],
  comments: [],
  error: null,
}

function withScore(scores: ScoreEntry[], score: ScoreEntry | null | undefined): ScoreEntry[] {
  if (!score) return scores
  const known = scores.some(({ playerId }) => playerId === score.playerId)
  if (!known) return [...scores, score]
  return scores.map((entry) => (entry.playerId === score.playerId ? score : entry))
}

export function roomStreamReducer(
  state: RoomStreamState,
  action: RoomStreamAction,
): RoomStreamState {
  if (action.type === 'reset') return INITIAL_ROOM_STREAM_STATE
  if (action.type === 'status') {
    return {
      ...state,
      status: action.status,
      error: action.error !== undefined ? action.error : state.error,
    }
  }

  const ev = action.event
  const rawOffsetMs = ev.serverNow - action.receivedAtMs

  // Always accept room.snapshot (rehydrates after reconnect or full resync)
  if (ev.type === 'room.snapshot') {
    if (ev.seq < state.lastSeq && state.snapshot !== null) {
      return state
    }
    return {
      ...state,
      status: 'connected',
      snapshot: ev.snapshot,
      lastSeq: ev.seq,
      clockOffsetMs: rawOffsetMs,
      error: null,
    }
  }

  // Smooth incremental clock samples to damp single-packet network jitter
  const clockOffsetMs =
    state.snapshot === null
      ? rawOffsetMs
      : Math.round(state.clockOffsetMs * 0.7 + rawOffsetMs * 0.3)

  // Strictly enforce monotonic seq dedupe for incremental SSE events
  if (ev.seq <= state.lastSeq) {
    return state
  }

  const prevSnap = state.snapshot
  if (!prevSnap) {
    return { ...state, lastSeq: ev.seq, clockOffsetMs }
  }

  switch (ev.type) {
    case 'phase.changed': {
      const enteringChallenge = ev.phase === 'CHALLENGE' && prevSnap.phase !== 'CHALLENGE'
      const enteringSabotage = ev.phase === 'SABOTAGE' && prevSnap.phase !== 'SABOTAGE'
      const enteringShowtime = ev.phase === 'SHOWTIME' && prevSnap.phase !== 'SHOWTIME'
      const enteringRunoff = ev.phase === 'RUNOFF' && prevSnap.phase !== 'RUNOFF'
      const newSpeaker = enteringShowtime || ev.activeDefendantSeat !== prevSnap.activeDefendantSeat
      const samePhase = ev.phase === prevSnap.phase
      const resetTurnResults = ev.phase === 'LOBBY' || enteringSabotage || enteringChallenge
      const resetVoteTallies = resetTurnResults || enteringRunoff
      return {
        ...state,
        lastSeq: ev.seq,
        clockOffsetMs,
        ...(resetTurnResults ? { lastTurnResult: null, turnResultsBySeat: {} } : {}),
        ...(resetVoteTallies ? { voteTalliesBySeat: {} } : {}),
        ...(newSpeaker ? { reactions: [] } : {}),
        snapshot: {
          ...prevSnap,
          believabilityPole: newSpeaker ? 0 : prevSnap.believabilityPole,
          phase: ev.phase,
          situationId: ev.situationId ?? prevSnap.situationId,
          twistId: ev.twistId ?? prevSnap.twistId,
          seq: ev.seq,
          serverNow: ev.serverNow,
          phaseEndsAt: ev.phaseEndsAt,
          activeDefendantSeat: ev.activeDefendantSeat,
          sabotageRound: ev.sabotageRound ?? prevSnap.sabotageRound,
          sabotageCards: enteringSabotage ? [] : prevSnap.sabotageCards,
          recordingWindow:
            ev.recordingWindow !== undefined
              ? ev.recordingWindow
              : samePhase
                ? (prevSnap.recordingWindow ?? null)
                : null,
          challengeRound: enteringChallenge ? prevSnap.challengeRound + 1 : prevSnap.challengeRound,
          challengeSelections:
            enteringChallenge || ev.phase === 'LOBBY' ? [] : prevSnap.challengeSelections,
          recordingSeats:
            ev.recordingSeats != null
              ? ev.recordingSeats
              : ev.phase === 'LOBBY'
                ? []
                : enteringShowtime
                  ? prevSnap.players
                      .filter((player) => player.role === 'defendant' && player.connected)
                      .map((player) => ({ seat: player.seat, status: 'recording' as const }))
                  : prevSnap.recordingSeats,
          readyPlayerIds:
            ev.phase === 'PREP' || ev.phase === 'LOBBY' ? [] : prevSnap.readyPlayerIds,
        },
      }
    }
    case 'player.joined': {
      const filtered = prevSnap.players.filter(
        (p) => p.id !== ev.player.id && (prevSnap.phase !== 'LOBBY' || p.seat !== ev.player.seat),
      )
      return {
        ...state,
        lastSeq: ev.seq,
        clockOffsetMs,
        snapshot: { ...prevSnap, seq: ev.seq, players: [...filtered, ev.player] },
      }
    }
    case 'player.left':
      return {
        ...state,
        lastSeq: ev.seq,
        clockOffsetMs,
        snapshot: {
          ...prevSnap,
          seq: ev.seq,
          players:
            prevSnap.phase === 'LOBBY' && ev.reason !== 'disconnect'
              ? prevSnap.players.filter((p) => p.id !== ev.playerId)
              : prevSnap.players.map((p) =>
                  p.id === ev.playerId ? { ...p, connected: false } : p,
                ),
        },
      }
    case 'player.ready':
      return {
        ...state,
        lastSeq: ev.seq,
        clockOffsetMs,
        snapshot: { ...prevSnap, seq: ev.seq, readyPlayerIds: ev.readyPlayerIds },
      }
    case 'challenge.picked':
      return {
        ...state,
        lastSeq: ev.seq,
        clockOffsetMs,
        snapshot: {
          ...prevSnap,
          seq: ev.seq,
          challengeSelections: [
            ...prevSnap.challengeSelections.filter((selection) => selection.seat !== ev.seat),
            { seat: ev.seat, challengeId: ev.challengeId, autoPicked: ev.autoPicked },
          ],
        },
      }
    case 'recording.level':
      return {
        ...state,
        lastSeq: ev.seq,
        clockOffsetMs,
        snapshot: {
          ...prevSnap,
          seq: ev.seq,
          recordingSeats:
            prevSnap.recordingWindow?.id === ev.recordingId
              ? prevSnap.recordingSeats.map((item) =>
                  item.seat === ev.seat && item.status === 'recording'
                    ? { ...item, levels: ev.levels, levelAt: ev.serverNow }
                    : item,
                )
              : prevSnap.recordingSeats,
        },
      }
    case 'recording.status':
      return {
        ...state,
        lastSeq: ev.seq,
        clockOffsetMs,
        snapshot: {
          ...prevSnap,
          seq: ev.seq,
          recordingSeats: prevSnap.recordingSeats.map((item) =>
            item.seat === ev.seat
              ? {
                  ...item,
                  status: ev.status,
                }
              : item,
          ),
        },
      }
    case 'card.thrown':
      return {
        ...state,
        lastSeq: ev.seq,
        clockOffsetMs,
        snapshot: {
          ...prevSnap,
          seq: ev.seq,
          sabotageCards: [...prevSnap.sabotageCards.filter((c) => c.id !== ev.card.id), ev.card],
        },
      }
    case 'turn.scored': {
      const defendant = prevSnap.players.find(
        (p) => p.seat === ev.result.seat && (p.role === 'defendant' || p.role === 'bot'),
      )
      const score: ScoreEntry | undefined =
        ev.score ??
        (defendant && {
          playerId: defendant.id,
          aiScore: ev.result.aiScore,
          crowdScore: 0,
          totalScore: ev.result.aiScore,
          mysteryHidden: false,
          titles: [],
        })
      return {
        ...state,
        lastSeq: ev.seq,
        clockOffsetMs,
        lastTurnResult: ev.result,
        turnResultsBySeat: { ...state.turnResultsBySeat, [ev.result.seat]: ev.result },
        snapshot: { ...prevSnap, seq: ev.seq, scores: withScore(prevSnap.scores, score) },
      }
    }
    case 'vote.updated':
      return {
        ...state,
        lastSeq: ev.seq,
        clockOffsetMs,
        voteTalliesBySeat: {
          ...state.voteTalliesBySeat,
          [String(ev.seat)]: { capCount: ev.capCount, savedCount: ev.savedCount },
        },
        snapshot: { ...prevSnap, seq: ev.seq, scores: withScore(prevSnap.scores, ev.score) },
      }
    case 'reaction.burst': {
      const nextPole = Math.max(-100, Math.min(100, prevSnap.believabilityPole + ev.poleDelta))
      const existing = state.reactions.find((r) => r.id === ev.stickerId)
      const nextReactions = existing
        ? state.reactions.map((r) =>
            r.id === ev.stickerId ? { ...r, count: r.count + ev.count } : r,
          )
        : [...state.reactions, { id: ev.stickerId as AssetId, count: ev.count }]
      return {
        ...state,
        lastSeq: ev.seq,
        clockOffsetMs,
        reactions: nextReactions.slice(-6),
        snapshot: { ...prevSnap, seq: ev.seq, believabilityPole: nextPole },
      }
    }
    case 'comment.posted':
      return {
        ...state,
        lastSeq: ev.seq,
        clockOffsetMs,
        comments: [
          ...state.comments,
          { seq: ev.seq, displayName: ev.displayName, text: ev.text },
        ].slice(-COMMENTS_ON_SCREEN),
        snapshot: { ...prevSnap, seq: ev.seq },
      }
    case 'episode.blockChanged':
      return {
        ...state,
        lastSeq: ev.seq,
        clockOffsetMs,
        snapshot: { ...prevSnap, seq: ev.seq, episodeRun: ev.episodeRun },
      }
    case 'room.closed':
      return {
        ...state,
        status: 'closed',
        lastSeq: ev.seq,
        clockOffsetMs,
        snapshot: { ...prevSnap, phase: 'CLOSED', seq: ev.seq, phaseEndsAt: null },
      }
    default:
      return state
  }
}

export function computeReconnectDelayMs(attempt: number): number {
  const safeAttempt = Math.max(0, Math.min(8, attempt))
  return Math.min(10_000, 500 * 2 ** safeAttempt)
}

export function computeJitteredReconnectDelayMs(
  attempt: number,
  random: () => number = Math.random,
): number {
  const base = computeReconnectDelayMs(attempt)
  const jitter = Math.round(base * 0.25 * (random() * 2 - 1))
  return Math.max(250, Math.min(12_500, base + jitter))
}

export function useRoomStream(params: {
  roomCode: string | null
  token?: string | null
  enabled?: boolean
  apiBaseUrl?: string
  onEvent?: (event: SSEEvent) => void
}) {
  const [state, dispatch] = useReducer(roomStreamReducer, INITIAL_ROOM_STREAM_STATE)
  const onEvent = useRef(params.onEvent)
  onEvent.current = params.onEvent
  const prevRoomRef = useRef<string | null>(params.roomCode?.toUpperCase() ?? null)
  const enabled = params.enabled ?? true

  useEffect(() => {
    const normalizedRoom = params.roomCode?.toUpperCase() ?? null
    if (prevRoomRef.current !== normalizedRoom) {
      prevRoomRef.current = normalizedRoom
      dispatch({ type: 'reset' })
    }
    if (!enabled || !params.roomCode) return
    let active = true
    let es: EventSource | null = null
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    let attempt = 0

    const base = (params.apiBaseUrl ?? '').replace(/\/$/, '')
    const roomUrl = `${base}/api/rooms/${encodeURIComponent(params.roomCode.toUpperCase())}`
    let stopSayingHere = () => {}

    const connect = () => {
      if (!active) return
      dispatch({ type: 'status', status: attempt === 0 ? 'connecting' : 'reconnecting' })
      const streamId = crypto.randomUUID()
      const query = new URLSearchParams({
        ...(params.token && { token: params.token }),
        stream: streamId,
      })
      es = new EventSource(`${roomUrl}/stream?${query}`, { withCredentials: true })

      const handleRaw = (ev: MessageEvent) => {
        if (!active || typeof ev.data !== 'string') return
        try {
          const parsed = SSEEvent.safeParse(JSON.parse(ev.data))
          if (parsed.success) {
            attempt = 0
            onEvent.current?.(parsed.data)
            dispatch({ type: 'event', event: parsed.data, receivedAtMs: Date.now() })
          }
        } catch {
          // Ignore malformed frame
        }
      }

      es.onopen = () => {
        if (!active) return
        attempt = 0
        stopSayingHere()
        stopSayingHere = keepSayingHere(roomUrl, streamId, params.token)
        dispatch({ type: 'status', status: 'connected', error: null })
      }

      const eventNames = [
        'room.snapshot',
        'phase.changed',
        'player.joined',
        'player.left',
        'player.ready',
        'card.thrown',
        'challenge.picked',
        'recording.level',
        'recording.status',
        'turn.scored',
        'vote.updated',
        'reaction.burst',
        'comment.posted',
        'episode.blockChanged',
        'room.closed',
      ]
      for (const name of eventNames) {
        es.addEventListener(name, handleRaw as EventListener)
      }
      es.onmessage = handleRaw

      es.onerror = () => {
        if (!active) return
        es?.close()
        es = null
        stopSayingHere()
        const delay = computeJitteredReconnectDelayMs(attempt)
        attempt += 1
        dispatch({
          type: 'status',
          status: 'reconnecting',
          error: i18n.t('lib.sse.reconnecting'),
        })
        retryTimer = setTimeout(connect, delay)
      }
    }

    connect()

    return () => {
      active = false
      if (retryTimer) clearTimeout(retryTimer)
      stopSayingHere()
      es?.close()
    }
  }, [enabled, params.roomCode, params.token, params.apiBaseUrl])

  return { state, dispatch }
}
