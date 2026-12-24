import type { RoomSnapshot, SoloTurnResponse } from '@ep/contracts'
import { useState } from 'react'

/** Between rounds the big screen tells what the last excuse led to, and before the first one the opening. */
export function useRoomStory(snapshot: RoomSnapshot | null) {
  const [heardRound, setHeardRound] = useState(0)
  const [isOpening, setIsOpening] = useState(false)
  const story = snapshot?.phase === 'LOBBY' ? snapshot.story : undefined
  const opening = story && (story.round === 0 ? story.turn : story.again)
  const isNews = story !== undefined && story.round > heardRound
  let telling: SoloTurnResponse | undefined
  if (isOpening) telling = opening
  else if (isNews) telling = story.turn
  return {
    story,
    telling,
    isOpening,
    hasOpening: opening !== undefined,
    open: () => setIsOpening(true),
    close: () => {
      setIsOpening(false)
      if (story) setHeardRound(story.round)
    },
  }
}
