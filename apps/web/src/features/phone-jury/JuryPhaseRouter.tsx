import {
  computeJuryStandings,
  computeRunoffDecision,
  type JurySnipeEntry,
  type JuryStanding,
  type Player,
  PredictResponse,
  type ReactionStickerId,
  type RoomSnapshot,
  type VoteChoice,
  VoteResponse,
  VoteStatusResponse,
} from '@ep/contracts'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { StreamConnectionStatus } from '../../lib/sse.ts'
import { JuryPredict } from './JuryPredict.tsx'
import { JuryResult } from './JuryResult.tsx'
import { JuryRoomClosed } from './JuryRoomClosed.tsx'
import { JuryRunoffVote } from './JuryRunoffVote.tsx'
import { JuryVote } from './JuryVote.tsx'

export function JuryReconnectBanner({
  reconnecting,
  errorText = null,
}: {
  reconnecting: boolean
  errorText?: string | null
}) {
  const { t } = useTranslation('phone')
  if (!reconnecting && !errorText) return null
  return (
    <div
      role={errorText ? 'alert' : 'status'}
      aria-live={errorText ? 'assertive' : 'polite'}
      className="rounded-md border-2 border-ink bg-marquee px-3 py-2 text-center font-display text-caption font-extrabold text-ink"
    >
      {errorText ? t('jury.reconnect.error') : t('jury.reconnect.banner')}
    </div>
  )
}

export function JuryPhaseRouter({
  roomCode,
  snapshot,
  player,
  playerToken,
  scoredTurnId,
  streamStatus,
  liveTallies,
  clockOffsetMs = 0,
  fakeMode = false,
}: {
  roomCode: string
  snapshot: RoomSnapshot
  player: Player
  scoredTurnId?: string
  streamStatus?: StreamConnectionStatus
  liveTallies?: Record<string, { capCount: number; savedCount: number }>
  playerToken: string | null
  clockOffsetMs?: number
  fakeMode?: boolean
}) {
  const { t } = useTranslation('phone')
  const [lockedPrediction, setLockedPrediction] = useState<number | null>(null)
  const [myVotes, setMyVotes] = useState<Record<string, VoteChoice>>({})
  const [runoffVotedSeat, setRunoffVotedSeat] = useState<number | null>(null)
  const [tallies, setTallies] = useState<Record<string, { capCount: number; savedCount: number }>>(
    {},
  )
  const [mySnipes, setMySnipes] = useState<JurySnipeEntry[]>([])
  const [activeSnipe, setActiveSnipe] = useState<JurySnipeEntry | null>(null)
  const [serverStandings, setServerStandings] = useState<JuryStanding[] | null>(null)
  const [serverRunoffSeats, setServerRunoffSeats] = useState<number[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [reactionNote, setReactionNote] = useState<string | null>(null)

  const lastSnipeCount = useRef(0)
  const revision = useRef(0)
  const inFlightRef = useRef(false)
  const mountedRef = useRef(true)
  const hydrateAbortRef = useRef<AbortController | null>(null)
  const actionAbortRef = useRef<AbortController | null>(null)
  const prevStreamStatusRef = useRef<StreamConnectionStatus | undefined>(streamStatus)
  const prevSeatRef = useRef<number | null>(snapshot.activeDefendantSeat)

  useEffect(() => {
    mountedRef.current = true
    const controller = new AbortController()
    actionAbortRef.current = controller
    return () => {
      mountedRef.current = false
      hydrateAbortRef.current?.abort()
      controller.abort()
    }
  }, [])

  const hydrateVotes = useCallback(async () => {
    const request = ++revision.current
    if (fakeMode || !playerToken) return
    hydrateAbortRef.current?.abort()
    const controller = new AbortController()
    hydrateAbortRef.current = controller
    try {
      const response = await fetch(`/api/rooms/${roomCode}/votes`, {
        headers: { authorization: `Bearer ${playerToken}` },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
      })
      if (!response.ok) {
        if (mountedRef.current && request === revision.current) {
          setErrorText(t('jury.reconnect.error'))
        }
        return
      }
      const status = VoteStatusResponse.parse(await response.json())
      if (!mountedRef.current || request !== revision.current) return
      const voted = status.phase === 'RUNOFF' ? Object.keys(status.myVoteBySeat)[0] : undefined
      setRunoffVotedSeat(voted ? Number(voted) : null)
      setLockedPrediction(status.myPredictionSeat)
      setMyVotes(status.myVoteBySeat)
      setTallies(status.tallies)
      setMySnipes(status.mySnipes)
      setServerStandings(status.juryStandings)
      setServerRunoffSeats(status.runoff.finalistSeats)
      setErrorText(null)
      const latestSnipe = status.mySnipes[status.mySnipes.length - 1]
      if (latestSnipe && status.mySnipes.length > lastSnipeCount.current)
        setActiveSnipe(latestSnipe)
      lastSnipeCount.current = status.mySnipes.length
    } catch {
      if (mountedRef.current && !controller.signal.aborted && request === revision.current) {
        setErrorText(t('jury.reconnect.error'))
      }
    }
  }, [fakeMode, playerToken, roomCode, t])

  useEffect(() => {
    if (
      snapshot.phase !== 'SHOWTIME' ||
      (!scoredTurnId && prevSeatRef.current !== snapshot.activeDefendantSeat)
    ) {
      setActiveSnipe(null)
    }
    prevSeatRef.current = snapshot.activeDefendantSeat
    setErrorText(null)
    void hydrateVotes()
    return () => {
      revision.current++
      hydrateAbortRef.current?.abort()
    }
  }, [hydrateVotes, snapshot.phase, snapshot.activeDefendantSeat, scoredTurnId])

  useEffect(() => {
    const prev = prevStreamStatusRef.current
    prevStreamStatusRef.current = streamStatus
    if (!fakeMode && prev === 'reconnecting' && streamStatus === 'connected') {
      void hydrateVotes()
    }
  }, [fakeMode, hydrateVotes, streamStatus])

  useEffect(() => {
    if (fakeMode || !liveTallies) return
    const entries = Object.entries(liveTallies)
    if (entries.length === 0) return
    setTallies((prev) => ({ ...prev, ...liveTallies }))
  }, [fakeMode, liveTallies])

  const runoffDecision = useMemo(() => {
    const scoreCandidates = snapshot.scores
      .map((entry) => {
        const match = snapshot.players.find((p) => p.id === entry.playerId)
        return match ? { seat: match.seat, score: entry.totalScore } : null
      })
      .filter((item): item is { seat: number; score: number } => item !== null)
    return computeRunoffDecision(scoreCandidates, snapshot.rules.scoring.runoffGap)
  }, [snapshot.players, snapshot.rules.scoring.runoffGap, snapshot.scores])

  const fallbackStandings = useMemo(() => {
    const jurors = snapshot.players
      .filter((p) => p.role === 'jury')
      .map((p) => ({
        playerId: fakeMode && p.seat === player.seat ? player.id : p.id,
        displayName: p.displayName,
      }))
    if (!jurors.some((j) => j.playerId === player.id)) {
      jurors.push({ playerId: player.id, displayName: player.displayName })
    }
    const winnerSeat = runoffDecision.finalistSeats[0] ?? null
    const predictions: Record<string, number> = {}
    if (lockedPrediction !== null) predictions[player.id] = lockedPrediction
    return computeJuryStandings({
      jurors,
      predictions,
      winnerSeat,
      snipesByPlayerId: { [player.id]: mySnipes },
      juryTop: snapshot.rules.points.juryTop,
      predictCorrectBonus: snapshot.rules.points.predictCorrect,
    })
  }, [
    fakeMode,
    lockedPrediction,
    mySnipes,
    player.displayName,
    player.id,
    player.seat,
    runoffDecision.finalistSeats,
    snapshot.players,
    snapshot.rules.points.predictCorrect,
    snapshot.rules.points.juryTop,
  ])

  const handlePredict = useCallback(
    async (targetSeat: number) => {
      if (inFlightRef.current) return
      setErrorText(null)
      if (fakeMode) {
        setLockedPrediction(targetSeat)
        return
      }
      if (!playerToken) {
        setErrorText(t('jury.predict.error'))
        return
      }
      inFlightRef.current = true
      setBusy(true)
      const signal = actionAbortRef.current
        ? AbortSignal.any([actionAbortRef.current.signal, AbortSignal.timeout(8000)])
        : AbortSignal.timeout(8000)
      try {
        const response = await fetch(`/api/rooms/${roomCode}/predict`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${playerToken}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ targetSeat }),
          signal,
        })
        if (!mountedRef.current) return
        if (response.status === 409) {
          const body = (await response.json().catch(() => ({}))) as { error?: string }
          if (body.error === 'ALREADY_VOTED') {
            setErrorText(t('jury.predict.alreadyVoted'))
            void hydrateVotes()
            return
          }
        }
        if (!response.ok) {
          setErrorText(t('jury.predict.error'))
          return
        }
        const parsed = PredictResponse.parse(await response.json())
        if (mountedRef.current) setLockedPrediction(parsed.targetSeat)
      } catch {
        if (mountedRef.current && !actionAbortRef.current?.signal.aborted) {
          setErrorText(t('jury.predict.error'))
        }
      } finally {
        inFlightRef.current = false
        if (mountedRef.current) setBusy(false)
      }
    },
    [fakeMode, hydrateVotes, playerToken, roomCode, t],
  )

  const handleVote = useCallback(
    async (seat: number, choice: VoteChoice) => {
      if (inFlightRef.current) return
      setErrorText(null)
      if (fakeMode) {
        if (snapshot.phase === 'RUNOFF') {
          setRunoffVotedSeat(seat)
          return
        }
        setMyVotes((prev) => ({ ...prev, [String(seat)]: choice }))
        setTallies((prev) => {
          const current = prev[String(seat)] ?? { capCount: 0, savedCount: 0 }
          return {
            ...prev,
            [String(seat)]: {
              capCount: current.capCount + (choice === 'cap' ? 1 : 0),
              savedCount: current.savedCount + (choice === 'saved' ? 1 : 0),
            },
          }
        })
        return
      }
      if (!playerToken) {
        setErrorText(t('jury.vote.error'))
        return
      }
      const isRunoff = snapshot.phase === 'RUNOFF'
      inFlightRef.current = true
      setBusy(true)
      const signal = actionAbortRef.current
        ? AbortSignal.any([actionAbortRef.current.signal, AbortSignal.timeout(8000)])
        : AbortSignal.timeout(8000)
      try {
        const response = await fetch(`/api/rooms/${roomCode}/vote`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${playerToken}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ seat, choice }),
          signal,
        })
        if (!mountedRef.current) return
        if (response.status === 409) {
          const body = (await response.json().catch(() => ({}))) as { error?: string }
          if (body.error === 'ALREADY_VOTED') {
            setErrorText(isRunoff ? t('jury.runoff.alreadyVoted') : t('jury.vote.alreadyVoted'))
            void hydrateVotes()
            return
          }
        }
        if (!response.ok) {
          setErrorText(isRunoff ? t('jury.runoff.error') : t('jury.vote.error'))
          return
        }
        const parsed = VoteResponse.parse(await response.json())
        if (!mountedRef.current) return
        if (parsed.phase === 'RUNOFF') {
          setRunoffVotedSeat(parsed.seat)
        } else {
          setMyVotes((prev) => ({ ...prev, [String(parsed.seat)]: parsed.myVote }))
        }
        setTallies((prev) => ({
          ...prev,
          [String(parsed.seat)]: { capCount: parsed.capCount, savedCount: parsed.savedCount },
        }))
      } catch {
        if (mountedRef.current && !actionAbortRef.current?.signal.aborted) {
          setErrorText(isRunoff ? t('jury.runoff.error') : t('jury.vote.error'))
        }
      } finally {
        inFlightRef.current = false
        if (mountedRef.current) setBusy(false)
      }
    },
    [fakeMode, hydrateVotes, playerToken, roomCode, snapshot.phase, t],
  )

  const handleReactBatch = useCallback(
    async (stickerId: ReactionStickerId, count: number): Promise<number> => {
      setReactionNote(null)
      if (fakeMode) return count
      if (!playerToken) return 0
      const signal = actionAbortRef.current
        ? AbortSignal.any([actionAbortRef.current.signal, AbortSignal.timeout(5000)])
        : AbortSignal.timeout(5000)
      try {
        const res = await fetch(`/api/rooms/${roomCode}/react`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${playerToken}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ stickerId, count }),
          signal,
        })
        if (!mountedRef.current) return 0
        if (res.status === 429) {
          setReactionNote(t('jury.react.rateLimited'))
          return 0
        }
        if (!res.ok) return 0
        return count
      } catch {
        if (mountedRef.current && !actionAbortRef.current?.signal.aborted) {
          setReactionNote(t('jury.reconnect.error'))
        }
        return 0
      }
    },
    [fakeMode, playerToken, roomCode, t],
  )

  const handleSimulateSnipe =
    import.meta.env.DEV && fakeMode
      ? () => {
          const card = snapshot.sabotageCards.find((c) => c.kind === 'banned')
          const entry: JurySnipeEntry = {
            word: card?.word ?? t('jury.preview.defaultSnipeWord'),
            targetSeat: card?.targetSeat ?? 1,
            bonusPoints: snapshot.rules.points.snipeBonus,
          }
          setMySnipes((prev) => [...prev, entry])
          setActiveSnipe(entry)
        }
      : undefined

  if (snapshot.phase === 'PREP') {
    return (
      <JuryPredict
        snapshot={snapshot}
        lockedSeat={lockedPrediction}
        clockOffsetMs={clockOffsetMs}
        busy={busy}
        errorText={errorText}
        onSubmit={(seat) => void handlePredict(seat)}
      />
    )
  }

  if (snapshot.phase === 'SHOWTIME') {
    const activeSeat =
      !fakeMode && snapshot.recordingWindow != null ? null : snapshot.activeDefendantSeat
    return (
      <JuryVote
        key={activeSeat ?? 'waiting'}
        snapshot={snapshot}
        targetSeat={activeSeat}
        myVote={activeSeat !== null ? (myVotes[String(activeSeat)] ?? null) : null}
        tally={
          activeSeat !== null
            ? (tallies[String(activeSeat)] ?? { capCount: 0, savedCount: 0 })
            : { capCount: 0, savedCount: 0 }
        }
        busy={busy}
        cooldownMs={fakeMode ? 0 : undefined}
        errorText={errorText}
        reactionNote={reactionNote}
        activeSnipe={activeSnipe}
        onDismissSnipe={() => setActiveSnipe(null)}
        onVote={(seat, choice) => void handleVote(seat, choice)}
        onReactBatch={handleReactBatch}
        onSimulateSnipe={handleSimulateSnipe}
      />
    )
  }

  if (snapshot.phase === 'RUNOFF') {
    const finalists = serverRunoffSeats?.length ? serverRunoffSeats : runoffDecision.finalistSeats
    return (
      <JuryRunoffVote
        snapshot={snapshot}
        finalistSeats={finalists}
        votedSeat={runoffVotedSeat}
        busy={busy}
        errorText={errorText}
        onVoteFinalist={(seat) => void handleVote(seat, 'saved')}
      />
    )
  }

  if (snapshot.phase === 'RESULTS') {
    return (
      <JuryResult
        snapshot={snapshot}
        playerId={player.id}
        standings={fakeMode ? fallbackStandings : (serverStandings ?? [])}
        loading={!fakeMode && serverStandings === null && !errorText}
        errorText={!fakeMode && serverStandings === null ? errorText : null}
        onRetry={!fakeMode ? () => void hydrateVotes() : undefined}
        mySnipeCount={mySnipes.length}
        mySnipeBonus={mySnipes.reduce((sum, hit) => sum + hit.bonusPoints, 0)}
      />
    )
  }

  return <JuryRoomClosed />
}
