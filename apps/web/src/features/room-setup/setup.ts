import { CreateRoomRequest, FeatureFlags, RoomCode, RoomSnapshot } from '@ep/contracts'
import { z } from 'zod'

const responseSchema = z.object({ roomCode: RoomCode, snapshot: RoomSnapshot })
const configSchema = z.object({ flags: FeatureFlags })
const REQUEST_TIMEOUT_MS = 8_000

export function readCreatedRoom(input: unknown) {
  const { roomCode, snapshot } = responseSchema.parse(input)
  if (snapshot.code !== roomCode) throw new Error('Room snapshot mismatch')
  return roomCode
}

export async function getFeatureFlags(): Promise<FeatureFlags> {
  const response = await fetch('/api/config', { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  if (!response.ok) throw new Error('Config unavailable')
  return configSchema.parse(await response.json()).flags
}

export async function createRoom(input: CreateRoomRequest) {
  const body = JSON.stringify(CreateRoomRequest.parse(input))
  const response = await fetch('/api/rooms', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (response.status === 401) return { status: 'auth' } as const
  if (response.status === 402) return { status: 'quota' } as const
  if (response.status === 429) return { status: 'rateLimit' } as const
  if (response.status !== 201) return { status: 'failed' } as const
  return { status: 'created', roomCode: readCreatedRoom(await response.json()) } as const
}
