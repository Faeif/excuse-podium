import { expect, test } from 'vitest'
import { buildFakeRoomSnapshot } from '../../lib/fakeRoom.ts'
import { speakingOrder } from './speakingOrder.ts'

const base = buildFakeRoomSnapshot('R327', 'classroom-r301', 'SHOWTIME')
const player = (seat: number, connected = true) => ({
  id: `d${seat}`,
  seat,
  role: 'defendant' as const,
  displayName: `P${seat}`,
  connected,
})
const room = {
  ...base,
  rules: { ...base.rules, turnOrder: 'oneByOne' as const },
  players: [player(3), player(1), player(2, false), player(4)],
  activeDefendantSeat: 1,
}

test('names who is speaking and who can still go next', () => {
  const order = speakingOrder(room)
  expect(order?.current.seat).toBe(1)
  expect(order?.upcoming.map(({ seat }) => seat)).toEqual([3, 4])
})

test('there is no order when everyone records together', () => {
  expect(speakingOrder({ ...room, rules: { ...room.rules, turnOrder: 'together' } })).toBeNull()
})
