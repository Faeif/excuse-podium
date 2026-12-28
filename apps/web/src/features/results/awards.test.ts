import { expect, test } from 'vitest'
import { buildFakeRoomSnapshot, buildFakeTurnResult } from '../../lib/fakeRoom.ts'
import { roundAwards } from './awards.ts'

const snapshot = buildFakeRoomSnapshot('R327', 'classroom-r301', 'RESULTS')
const turn = { ...buildFakeTurnResult(), challengeBonus: null }

test('a quiet round hands out no awards', () => {
  expect(roundAwards(snapshot, {})).toEqual([])
  expect(roundAwards(snapshot, { 1: turn })).toEqual([])
})

test('awards name the players whose cards and challenges landed', () => {
  const awards = roundAwards(snapshot, {
    1: {
      ...turn,
      challengeBonus: 100,
      hitBannedWords: ['ลืม'],
      snipedHits: [{ word: 'แมว', thrownByPlayerId: 'jury-1', bonusPoints: 200 }],
    },
  })
  expect(awards).toEqual([
    { kind: 'troublemaker', playerName: 'ปาล์ม', word: 'ลืม' },
    { kind: 'sniper', playerName: 'ปาล์ม', word: 'แมว' },
    { kind: 'daredevil', playerName: 'บอส' },
  ])
})

test('an award is skipped when its player has left the room', () => {
  const snipedHits = [{ word: 'แมว', thrownByPlayerId: 'gone', bonusPoints: 200 }]
  expect(roundAwards(snapshot, { 1: { ...turn, snipedHits } })).toEqual([])
})
