import type { Player, RoomSnapshot } from '@ep/contracts'
import { useCallback } from 'react'
import { z } from 'zod'
import { useSession } from '../../lib/auth-client.ts'
import type { FakeDisplayPhase } from '../../lib/fakeRoom.ts'
import type { RoomStreamState } from '../../lib/sse.ts'
import { useRoomStory } from '../room-story/useRoomStory.ts'
import { canThrowSabotage } from '../showtime/Sabotage.tsx'
import { type RoomDirector, useRoomShow } from '../showtime/useRoomShow.ts'
import { closeRoom, nextRound } from './roomActions.ts'

const TIMEOUT_MS = 5_000
const SignedUrl = z.object({ url: z.string().startsWith('/api/rooms/') })

const isRecordingNow = ({ phase, recordingWindow, recordingSeats }: RoomSnapshot, me: Player) =>
  phase === 'SHOWTIME' &&
  Boolean(recordingWindow) &&
  recordingSeats.some(({ seat, status }) => seat === me.seat && status === 'recording')

/** Whether this player has something to do right now, rather than something to watch. */
export function isActing(snapshot: RoomSnapshot, me: Player): boolean {
  const { phase } = snapshot
  if (phase === 'LOBBY' || phase === 'CLOSED') return true
  if (phase === 'SABOTAGE') return canThrowSabotage(snapshot, me)
  if (phase === 'PREP' || phase === 'CHALLENGE') return me.role === 'defendant'
  return isRecordingNow(snapshot, me)
}

/** The big screen's job, done on a player's own device. */
export function useApartRoom({
  roomCode,
  playerToken,
  me,
  liveStream,
  direction,
}: {
  roomCode: string
  playerToken: string | null
  me: Player | null
  liveStream: RoomStreamState
  direction: RoomDirector
}) {
  const { data: session } = useSession()
  const { snapshot, turnResultsBySeat, lastTurnResult } = liveStream
  const isApart = snapshot?.mode === 'online' && me !== null
  const tale = useRoomStory(isApart ? snapshot : null)
  const activeSeat = snapshot?.activeDefendantSeat ?? null
  const turnResult = activeSeat === null ? lastTurnResult : turnResultsBySeat[activeSeat]
  const activePhase: FakeDisplayPhase = snapshot?.phase ?? 'LOBBY'
  const voiceUrl = useCallback(
    async (filename: string) => {
      const asked = new URLSearchParams({ kind: 'tts', key: filename })
      const response = await fetch(`/api/rooms/${roomCode}/media/token?${asked}`, {
        headers: { authorization: `Bearer ${playerToken}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      return response.ok ? SignedUrl.parse(await response.json()).url : null
    },
    [playerToken, roomCode],
  )
  const show = useRoomShow({
    isOn: isApart,
    fakeMode: false,
    activePhase,
    isRecording: Boolean(snapshot?.recordingWindow),
    isTelling: tale.telling !== undefined,
    turnResult,
    cues: direction.cues,
    voiceUrl,
  })

  const host = snapshot?.players.find(({ role }) => role === 'host')
  const isHost = host !== undefined && host.id === session?.user.id
  const mayStart = isHost || (host?.connected === false && me?.role === 'defendant')
  return {
    isApart,
    isHost,
    tale,
    turnResult,
    activePhase,
    show,
    isActing: isApart && snapshot && me ? isActing(snapshot, me) && !tale.telling : false,
    stageHost: mayStart
      ? {
          playAgain: async () => void (await nextRound(roomCode, playerToken)),
          ...(isHost && { closeRoom: async () => void (await closeRoom(roomCode)) }),
        }
      : undefined,
  }
}
