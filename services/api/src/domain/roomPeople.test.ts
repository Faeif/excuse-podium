import type { OpenRoom, RoomSnapshot } from '@ep/contracts'
import { expect, test } from 'vitest'
import { byReadiness, isFull, openRoomOf, withoutPlayer } from './roomPeople.ts'

const player = (id: string, seat: number, connected = true) => ({
  id,
  seat,
  role: seat === 0 ? ('host' as const) : ('defendant' as const),
  displayName: id,
  connected,
})
const room = (over: Partial<RoomSnapshot> = {}) =>
  ({
    code: 'ABCD',
    stageId: 'classroom-r301',
    locale: 'th',
    phase: 'LOBBY',
    players: [player('host', 0), player('a', 1), player('b', 2)],
    door: { maxPeople: 2, isListed: true, isLocked: false },
    ...over,
  }) as RoomSnapshot

test('the host does not take up one of the chairs', () => {
  expect(isFull(room())).toBe(true)
  expect(isFull(room({ door: { maxPeople: 3, isListed: true, isLocked: false } }))).toBe(false)
  expect(isFull(room({ door: undefined }))).toBe(false)
})

test('somebody sent away frees the chair in the lobby but keeps a name mid-round', () => {
  const ids = (snapshot: RoomSnapshot) => snapshot.players.map(({ id }) => id)
  expect(ids(withoutPlayer(room(), 'a', 'kicked'))).toEqual(['host', 'b'])
  const playing = withoutPlayer(room({ phase: 'SHOWTIME' }), 'a', 'kicked')
  expect(ids(playing)).toEqual(['host', 'a', 'b'])
  expect(playing.players[1]?.connected).toBe(false)
  expect(isFull(playing)).toBe(false)
})

test('a dropped connection keeps its chair', () => {
  expect(withoutPlayer(room(), 'a', 'disconnect').players[1]).toMatchObject({
    id: 'a',
    connected: false,
  })
})

test('strangers only see rooms they can enter, and learn no names', () => {
  expect(openRoomOf(room())).toBeNull()
  const door = { maxPeople: 4, isListed: true, isLocked: false }
  expect(openRoomOf(room({ door }))).toEqual({
    code: 'ABCD',
    stageId: 'classroom-r301',
    locale: 'th',
    isPlaying: false,
    people: 2,
    maxPeople: 4,
  })
  expect(openRoomOf(room({ door: { ...door, isLocked: true } }))).toBeNull()
  expect(openRoomOf(room({ door: { ...door, isListed: false } }))).toBeNull()
  expect(openRoomOf(room({ door, phase: 'CLOSED' }))).toBeNull()
})

test('the waiting room with the fewest empty chairs is offered first', () => {
  const open = (code: string, people: number, isPlaying = false) =>
    ({ code, people, maxPeople: 6, isPlaying }) as OpenRoom
  const rooms = [open('BUSY', 5, true), open('LONE', 1), open('NEAR', 5)]
  expect(rooms.sort(byReadiness).map(({ code }) => code)).toEqual(['NEAR', 'LONE', 'BUSY'])
})
