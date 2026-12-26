import { type JuryStanding, VoteStatusResponse } from '@ep/contracts'
import { useEffect, useState } from 'react'

const TIMEOUT_MS = 5000

/** How the jury did this round, for the screen of whoever runs the room. Empty until it is known. */
export function useJuryStandings(roomCode: string, isHost: boolean): readonly JuryStanding[] {
  const [standings, setStandings] = useState<readonly JuryStanding[]>([])
  useEffect(() => {
    if (!isHost) return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(TIMEOUT_MS)])
    void fetch(`/api/rooms/${roomCode}/votes`, { signal })
      .then(async (response) =>
        response.ok ? VoteStatusResponse.parse(await response.json()).juryStandings : [],
      )
      .then((found) => {
        if (!signal.aborted) setStandings(found)
      })
      // The results are complete without it.
      .catch(() => undefined)
    return () => controller.abort()
  }, [roomCode, isHost])
  return standings
}
