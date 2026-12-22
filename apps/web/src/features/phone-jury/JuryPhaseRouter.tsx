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
      role="status"
      aria-live="polite"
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
  clockOffsetMs = 0,
  fakeMode = false,
}: {
  roomCode: string
  snapshot: RoomSnapshot
  player: Player
  scoredTurnId?: string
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
  const hydrateVotes = useCallback(async () => {
    const request = ++revision.current
    if (fakeMode || !playerToken) return
    try {
      const response = await fetch(`/api/rooms/${roomCode}/votes`, {
        headers: { authorization: `Bearer ${playerToken}` },
        signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) return
      const status = VoteStatusResponse.parse(await response.json())
      if (request !== revision.current) return
      if (status.phase === 'RUNOFF') {
        const voted = Object.keys(status.myVoteBySeat)[0]
        setRunoffVotedSeat(voted ? Number(voted) : null)
      }
      setLockedPrediction(status.myPredictionSeat)
      setMyVotes(status.myVoteBySeat)
      setTallies(status.tallies)
      setMySnipes(status.mySnipes)
      setServerStandings(status.juryStandings)
      setServerRunoffSeats(status.runoff.finalistSeats)
      const latestSnipe = status.mySnipes[status.mySnipes.length - 1]
      if (latestSnipe && status.mySnipes.length > lastSnipeCount.current)
        setActiveSnipe(latestSnipe)
      lastSnipeCount.current = status.mySnipes.length
    } catch {
      if (request === revision.current) setErrorText(t('jury.reconnect.error'))
    }
  }, [fakeMode, playerToken, roomCode, t])

  useEffect(() => {
    if (!scoredTurnId || snapshot.phase !== 'SHOWTIME') setActiveSnipe(null)
    if (snapshot.activeDefendantSeat !== null || snapshot.phase !== 'SHOWTIME') {
      setErrorText(null)
      void hydrateVotes()
    }
    return () => {
      revision.current++
    }
  }, [hydrateVotes, snapshot.phase, snapshot.activeDefendantSeat, scoredTurnId])

  const runoffDecision = useMemo(() => {
    const scoreCandidates = snapshot.scores
      .map((entry) => {
        const match = snapshot.players.find((p) => p.id === entry.playerId)
        return match ? { seat: match.seat, score: entry.aiScore } : null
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
  ])

  const handlePredict = async (targetSeat: number) => {
    setErrorText(null)
    if (fakeMode) {
      setLockedPrediction(targetSeat)
      return
    }
    if (!playerToken) {
      setErrorText(t('jury.predict.error'))
      return
    }
    setBusy(true)
    try {
      const response = await fetch(`/api/rooms/${roomCode}/predict`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${playerToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ targetSeat }),
        signal: AbortSignal.timeout(8000),
      })
      if (response.status === 409) {
        const body = (await response.json().catch(() => ({}))) as { error?: string }
        if (body.error === 'ALREADY_VOTED') {
          setLockedPrediction(targetSeat)
          setErrorText(t('jury.predict.alreadyVoted'))
          return
        }
      }
      if (!response.ok) {
        setErrorText(t('jury.predict.error'))
        return
      }
      const parsed = PredictResponse.parse(await response.json())
      setLockedPrediction(parsed.targetSeat)
    } catch {
      setErrorText(t('jury.predict.error'))
    } finally {
      setBusy(false)
    }
  }

  const handleVote = async (seat: number, choice: VoteChoice) => {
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
    setBusy(true)
    try {
      const response = await fetch(`/api/rooms/${roomCode}/vote`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${playerToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ seat, choice }),
        signal: AbortSignal.timeout(8000),
      })
      if (response.status === 409) {
        const body = (await response.json().catch(() => ({}))) as { error?: string }
        if (body.error === 'ALREADY_VOTED') {
          setErrorText(
            snapshot.phase === 'RUNOFF'
              ? t('jury.runoff.alreadyVoted')
              : t('jury.vote.alreadyVoted'),
          )
          void hydrateVotes()
          return
        }
      }
      if (!response.ok) {
        setErrorText(snapshot.phase === 'RUNOFF' ? t('jury.runoff.error') : t('jury.vote.error'))
        return
      }
      const parsed = VoteResponse.parse(await response.json())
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
      setErrorText(snapshot.phase === 'RUNOFF' ? t('jury.runoff.error') : t('jury.vote.error'))
    } finally {
      setBusy(false)
    }
  }

  const handleReactBatch = (stickerId: ReactionStickerId, count: number) => {
    setReactionNote(null)
    if (fakeMode || !playerToken) return
    void fetch(`/api/rooms/${roomCode}/react`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${playerToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ stickerId, count }),
      signal: AbortSignal.timeout(5000),
    })
      .then((res) => {
        if (res.status === 429) setReactionNote(t('jury.react.rateLimited'))
      })
      .catch(() => setReactionNote(t('jury.reconnect.error')))
  }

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
    const activeSeat = snapshot.activeDefendantSeat ?? 1
    return (
      <JuryVote
        snapshot={snapshot}
        targetSeat={activeSeat}
        myVote={myVotes[String(activeSeat)] ?? null}
        tally={tallies[String(activeSeat)] ?? { capCount: 0, savedCount: 0 }}
        busy={busy}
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
        standings={serverStandings?.length ? serverStandings : fallbackStandings}
        mySnipeCount={mySnipes.length}
        mySnipeBonus={mySnipes.reduce((sum, hit) => sum + hit.bonusPoints, 0)}
      />
    )
  }

  return <JuryRoomClosed />
}
