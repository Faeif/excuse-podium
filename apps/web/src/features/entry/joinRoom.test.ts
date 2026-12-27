import { describe, expect, test } from 'vitest'
import { resolveJoinRoomPath } from './joinRoom.ts'

describe('Home room-code entry', () => {
  test('opens the phone join page with a normalized room code or invite URL', () => {
    expect(resolveJoinRoomPath('  r327  ')).toBe('/j/R327')
    expect(resolveJoinRoomPath('https://example.test/j/r327?lang=th')).toBe('/j/R327')
    expect(resolveJoinRoomPath('https://example.test/room/R327')).toBe('/j/R327')
  })

  test.each(['', 'R32', 'R327A', '0123', 'R3 7', 'https://example.test/R327'])(
    'keeps an invalid room code on Home (%s)',
    (input) => {
      expect(resolveJoinRoomPath(input)).toBeNull()
    },
  )
})
