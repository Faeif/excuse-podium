import { RoomCode } from '@ep/contracts'

const LINK_CODE_RE = /(?:\/(?:j|room)\/)([a-z0-9]{4})(?:[/?#]|$)/i

/** Accepts either a 4-character room code or a full invite link (e.g. https://.../j/R327). */
export function resolveJoinRoomPath(input: string): string | null {
  const trimmed = input.trim()
  const matched = LINK_CODE_RE.exec(trimmed)?.[1] ?? trimmed
  const code = RoomCode.safeParse(matched.toUpperCase())
  return code.success ? `/j/${code.data}` : null
}
