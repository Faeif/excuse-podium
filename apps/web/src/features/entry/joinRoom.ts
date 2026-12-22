import { RoomCode } from '@ep/contracts'

export function resolveJoinRoomPath(input: string): string | null {
  const code = RoomCode.safeParse(input.trim().toUpperCase())
  return code.success ? `/j/${code.data}` : null
}
