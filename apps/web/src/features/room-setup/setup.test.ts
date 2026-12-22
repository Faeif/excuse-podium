import { describe, expect, it } from 'vitest'
import snapshot from '../../../../../packages/contracts/fixtures/room-snapshot.valid.json' with {
  type: 'json',
}
import { readCreatedRoom } from './setup.ts'

describe('room creation result', () => {
  it('accepts only the room in the server snapshot', () => {
    expect(readCreatedRoom({ roomCode: snapshot.code, snapshot })).toBe(snapshot.code)
    expect(() => readCreatedRoom({ roomCode: 'ABCD', snapshot })).toThrow()
    expect(() => readCreatedRoom({ roomCode: snapshot.code })).toThrow()
  })
})
