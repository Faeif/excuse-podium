import type { DoorChange } from '@ep/contracts'

const TIMEOUT_MS = 8_000

/** True when the room did it. The host is known by the session, everybody else by the seat's token. */
async function ask(roomCode: string, path: string, body: unknown, token?: string | null) {
  try {
    const response = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}/${path}`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'content-type': 'application/json',
        ...(token && { authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    return response.ok
  } catch {
    return false
  }
}

export const nextRound = (roomCode: string, token: string | null) =>
  ask(roomCode, 'phase', { kind: 'advance' }, token)
export const closeRoom = (roomCode: string) =>
  ask(roomCode, 'phase', { kind: 'close', reason: 'finished' })
export const changeDoor = (roomCode: string, change: DoorChange) => ask(roomCode, 'door', change)
export const kick = (roomCode: string, playerId: string) => ask(roomCode, 'kick', { playerId })
export const leave = (roomCode: string, token: string) => ask(roomCode, 'leave', {}, token)
