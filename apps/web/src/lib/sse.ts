import { type RoomSnapshot, SSEEvent, type TurnResponse } from '@ep/contracts'
import { useEffect, useReducer, useRef } from 'react'
import i18n from '../app/i18n.ts'

export type StreamConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'closed'

export interface RoomStreamState {
  status: StreamConnectionStatus
  snapshot: RoomSnapshot | null
  lastSeq: number
  clockOffsetMs: number
  lastTurnResult: TurnResponse | null
  reactions: Array<{ id: string; label: string; count: number }>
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
  reactions: [],
  error: null,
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
  const clockOffsetMs = ev.serverNow - action.receivedAtMs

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
      clockOffsetMs,
      error: null,
    }
  }

  // Strictly enforce monotonic seq dedupe for incremental SSE events
  if (ev.seq <= state.lastSeq) {
    return state
  }

  const prevSnap = state.snapshot
  if (!prevSnap) {
    return { ...state, lastSeq: ev.seq, clockOffsetMs }
  }

  switch (ev.type) {
    case 'phase.changed':
      return {
        ...state,
        lastSeq: ev.seq,
        clockOffsetMs,
        snapshot: {
          ...prevSnap,
          phase: ev.phase,
          seq: ev.seq,
          serverNow: ev.serverNow,
          phaseEndsAt: ev.phaseEndsAt,
          activeDefendantSeat: ev.activeDefendantSeat,
          sabotageRound: ev.sabotageRound ?? prevSnap.sabotageRound,
          sabotageCards:
            ev.phase === 'SABOTAGE' && prevSnap.phase !== 'SABOTAGE' ? [] : prevSnap.sabotageCards,
          recordingWindow: ev.recordingWindow ?? null,
          challengeRound:
            ev.phase === 'CHALLENGE' ? prevSnap.challengeRound + 1 : prevSnap.challengeRound,
          challengeSelections:
            ev.phase === 'CHALLENGE' || ev.phase === 'LOBBY' ? [] : prevSnap.challengeSelections,
          recordingSeats:
            ev.recordingSeats ??
            (ev.phase === 'SHOWTIME' && prevSnap.phase !== 'SHOWTIME'
              ? prevSnap.players
                  .filter((player) => player.role === 'defendant' && player.connected)
                  .map((player) => ({ seat: player.seat, status: 'recording' as const }))
              : prevSnap.recordingSeats),
          readyPlayerIds:
            ev.phase === 'PREP' || ev.phase === 'LOBBY' ? [] : prevSnap.readyPlayerIds,
        },
      }
    case 'player.joined': {
      const filtered = prevSnap.players.filter((p) => p.id !== ev.player.id)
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
          players: prevSnap.players.map((p) =>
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
    case 'turn.scored':
      return {
        ...state,
        lastSeq: ev.seq,
        clockOffsetMs,
        lastTurnResult: ev.result,
        snapshot: { ...prevSnap, seq: ev.seq },
      }
    case 'reaction.burst': {
      const nextPole = Math.max(-100, Math.min(100, prevSnap.believabilityPole + ev.poleDelta))
      const existing = state.reactions.find((r) => r.id === ev.stickerId)
      const nextReactions = existing
        ? state.reactions.map((r) =>
            r.id === ev.stickerId ? { ...r, count: r.count + ev.count } : r,
          )
        : [
            ...state.reactions,
            { id: ev.stickerId, label: ev.stickerId.replace('sticker.', ''), count: ev.count },
          ]
      return {
        ...state,
        lastSeq: ev.seq,
        clockOffsetMs,
        reactions: nextReactions.slice(-6),
        snapshot: { ...prevSnap, seq: ev.seq, believabilityPole: nextPole },
      }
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
      return { ...state, lastSeq: ev.seq, clockOffsetMs }
  }
}

export function computeReconnectDelayMs(attempt: number): number {
  const safeAttempt = Math.max(0, Math.min(8, attempt))
  return Math.min(10_000, 500 * 2 ** safeAttempt)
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
  const enabled = params.enabled ?? true

  useEffect(() => {
    if (!enabled || !params.roomCode) return
    let active = true
    let es: EventSource | null = null
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    let attempt = 0

    const base = (params.apiBaseUrl ?? '').replace(/\/$/, '')
    const query = params.token ? `?token=${encodeURIComponent(params.token)}` : ''
    const url = `${base}/api/rooms/${encodeURIComponent(params.roomCode.toUpperCase())}/stream${query}`

    const connect = () => {
      if (!active) return
      dispatch({ type: 'status', status: attempt === 0 ? 'connecting' : 'reconnecting' })
      es = new EventSource(url, { withCredentials: true })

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
        const delay = computeReconnectDelayMs(attempt)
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
      es?.close()
    }
  }, [enabled, params.roomCode, params.token, params.apiBaseUrl])

  return { state, dispatch }
}
