import { readFileSync } from 'node:fs'
import { RoomSnapshot, SSEEvent } from '@ep/contracts'
import { expect, test } from 'vitest'
import { rankSpeakers } from '../features/results/rankSpeakers.ts'
import { INITIAL_ROOM_STREAM_STATE, type RoomStreamState, roomStreamReducer } from './sse.ts'

const room = RoomSnapshot.parse(
  JSON.parse(
    readFileSync(
      new URL('../../../../packages/contracts/fixtures/room-snapshot.valid.json', import.meta.url),
      'utf8',
    ),
  ),
)

test('a runoff vote moves the pick of the room to the top of the podium', () => {
  const first = room.players.find(({ role }) => role === 'defendant')
  if (!first) throw new Error('fixture needs a speaker')
  const second = { ...first, id: 'p_def2', seat: 2 }
  const players = [...room.players, second]
  const scored = (playerId: string, totalScore: number) => ({
    playerId,
    aiScore: totalScore,
    crowdScore: 500,
    totalScore,
    mysteryHidden: false,
    titles: [],
  })
  const scores = [scored(first.id, 700), scored(second.id, 690)]
  const voted = SSEEvent.parse({
    type: 'vote.updated',
    roomCode: room.code,
    seq: room.seq + 1,
    serverNow: room.serverNow,
    seat: second.seat,
    capCount: 0,
    savedCount: 1,
    score: { ...scores[1], runoffVotes: 1 },
  })
  const state = {
    ...INITIAL_ROOM_STREAM_STATE,
    snapshot: { ...room, players, scores },
    lastSeq: room.seq,
  }
  const next = roomStreamReducer(state, {
    type: 'event',
    event: voted,
    receivedAtMs: room.serverNow,
  })
  if (!next.snapshot) throw new Error('lost the room')
  expect(rankSpeakers(next.snapshot)[0]?.player.id).toBe(second.id)
})

test('the big screen keeps only the latest comments, in the order they were sent', () => {
  const connected = { ...INITIAL_ROOM_STREAM_STATE, snapshot: room, lastSeq: room.seq }
  const texts = Array.from({ length: 12 }, (_, index) => `แซว ${index}`)
  const state = texts.reduce<RoomStreamState>(
    (previous, text, index) =>
      roomStreamReducer(previous, {
        type: 'event',
        receivedAtMs: room.serverNow,
        event: SSEEvent.parse({
          type: 'comment.posted',
          roomCode: room.code,
          seq: room.seq + index + 1,
          serverNow: room.serverNow,
          displayName: 'ปาล์ม',
          text,
        }),
      }),
    connected,
  )
  const shown = state.comments.map(({ text }) => text)
  expect(shown).toEqual(texts.slice(-shown.length))
  expect(shown.length).toBeLessThan(texts.length)
})
