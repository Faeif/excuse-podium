import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { PlayerRole, RoomCode } from '@ep/contracts'
import { z } from 'zod'

// 32 unambiguous uppercase chars (excludes O/0/I/1) — 32 divides 256 evenly so byte & 31 is uniform
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateRoomCode(): string {
  const bytes = randomBytes(4)
  let code = ''
  for (let i = 0; i < 4; i++) {
    code += ROOM_CODE_ALPHABET[(bytes[i] ?? 0) & 31]
  }
  return RoomCode.parse(code)
}

export const PlayerTokenClaims = z
  .object({
    roomCode: RoomCode,
    playerId: z.string().min(1).max(64),
    seat: z.number().int().min(0).max(64),
    role: PlayerRole,
    exp: z.number().int().positive(),
  })
  .strict()

export type PlayerTokenClaims = z.infer<typeof PlayerTokenClaims>

function toBase64Url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url')
}

export function signPlayerToken(claims: PlayerTokenClaims, secret: string): string {
  const valid = PlayerTokenClaims.parse(claims)
  const payload = toBase64Url(JSON.stringify(valid))
  const sig = createHmac('sha256', secret).update(payload).digest('base64url')
  return `${payload}.${sig}`
}

export function verifyPlayerToken(
  token: string,
  secret: string,
  nowSec = Math.floor(Date.now() / 1000),
): PlayerTokenClaims | null {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [payload, providedSig] = parts
  if (!payload || !providedSig) return null

  const expectedSig = createHmac('sha256', secret).update(payload).digest('base64url')
  const a = Buffer.from(providedSig, 'utf8')
  const b = Buffer.from(expectedSig, 'utf8')
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as unknown
    const parsed = PlayerTokenClaims.safeParse(decoded)
    if (!parsed.success) return null
    if (parsed.data.exp <= nowSec) return null
    return parsed.data
  } catch {
    return null
  }
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null
  const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim())
  return match?.[1] ?? null
}
