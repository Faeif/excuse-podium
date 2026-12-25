import type { RoomSnapshot, SSEEvent } from '@ep/contracts'
import type { RedisRoomStore } from '../adapters/pubsub.ts'
import { AppError } from '../lib/errors.ts'
import { type DepartureReason, withoutPlayer } from './roomPeople.ts'

const COMMIT_ATTEMPTS = 8

type RoomChange = { next: RoomSnapshot; event: SSEEvent }

/** Applies a change to whatever the room looks like by the time it is saved; null leaves it alone. */
export async function changeRoom(
  store: RedisRoomStore,
  code: string,
  change: (snapshot: RoomSnapshot, stamp: { seq: number; serverNow: number }) => RoomChange | null,
): Promise<RoomSnapshot> {
  for (let attempt = 0; attempt < COMMIT_ATTEMPTS; attempt++) {
    const snapshot = await store.getSnapshot(code)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
    const changed = change(snapshot, { seq: snapshot.seq + 1, serverNow: Date.now() })
    if (!changed) return snapshot
    const saved = await store.commitTransition(
      snapshot.seq,
      changed.next,
      changed.event,
      changed.next.phaseEndsAt,
    )
    if (saved.status === 'ok') return saved.snapshot
    if (saved.status === 'not_found') throw new AppError(404, 'ROOM_NOT_FOUND')
  }
  throw new AppError(409, 'INVALID_PHASE')
}

export function depart(
  store: RedisRoomStore,
  code: string,
  playerId: string,
  reason: DepartureReason,
): Promise<RoomSnapshot> {
  return changeRoom(store, code, (snapshot, stamp) => {
    const player = snapshot.players.find(({ id }) => id === playerId)
    if (!player || (reason === 'disconnect' && !player.connected)) return null
    return {
      next: { ...withoutPlayer(snapshot, playerId, reason), ...stamp },
      event: { type: 'player.left', roomCode: code, ...stamp, playerId, reason },
    }
  })
}

export function comeBack(store: RedisRoomStore, code: string, playerId: string) {
  return changeRoom(store, code, (snapshot, stamp) => {
    const player = snapshot.players.find(({ id }) => id === playerId)
    if (!player || player.connected) return null
    const back = { ...player, connected: true }
    return {
      next: {
        ...snapshot,
        ...stamp,
        players: snapshot.players.map((other) => (other.id === playerId ? back : other)),
      },
      event: { type: 'player.joined', roomCode: code, ...stamp, player: back },
    }
  })
}
