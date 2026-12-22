import { createHmac, timingSafeEqual } from 'node:crypto'

export type MediaKind = 'clip' | 'tts'

export type MediaTokenPayload = {
  roomCode: string
  kind: MediaKind
  key: string
  expMs: number
}

const SAFE_MEDIA_KEY_RE = /^[a-zA-Z0-9._-]{1,128}$/

export function isValidMediaKey(key: string): boolean {
  return SAFE_MEDIA_KEY_RE.test(key) && !key.includes('..')
}

export function signMediaToken(payload: MediaTokenPayload, secret: string): string {
  const canonical = `${payload.roomCode}:${payload.kind}:${payload.key}:${payload.expMs}`
  return createHmac('sha256', secret).update(canonical).digest('base64url')
}

export function verifyMediaToken(
  input: MediaTokenPayload & { sig: string },
  secret: string,
  nowMs = Date.now(),
): boolean {
  if (!Number.isFinite(input.expMs) || input.expMs <= nowMs) return false
  if (!isValidMediaKey(input.key)) return false
  const expected = signMediaToken(
    {
      roomCode: input.roomCode,
      kind: input.kind,
      key: input.key,
      expMs: input.expMs,
    },
    secret,
  )
  const expectedBuf = Buffer.from(expected, 'utf8')
  const actualBuf = Buffer.from(input.sig, 'utf8')
  if (expectedBuf.length !== actualBuf.length) return false
  return timingSafeEqual(expectedBuf, actualBuf)
}

export type ByteRangeResult =
  | { status: 200; start: 0; end: number }
  | { status: 206; start: number; end: number }
  | { status: 416 }

export function parseByteRange(
  rangeHeader: string | undefined,
  totalBytes: number,
): ByteRangeResult {
  if (totalBytes <= 0) return { status: 416 }
  if (!rangeHeader) return { status: 200, start: 0, end: totalBytes - 1 }
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim())
  if (!match) return { status: 416 }
  const [, rawStart, rawEnd] = match
  if (!rawStart && !rawEnd) return { status: 416 }

  if (!rawStart && rawEnd) {
    const suffix = Number(rawEnd)
    if (!Number.isInteger(suffix) || suffix <= 0) return { status: 416 }
    const start = Math.max(0, totalBytes - suffix)
    return { status: 206, start, end: totalBytes - 1 }
  }

  const start = Number(rawStart)
  const end = rawEnd ? Math.min(Number(rawEnd), totalBytes - 1) : totalBytes - 1
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    start >= totalBytes ||
    start > end
  ) {
    return { status: 416 }
  }
  return { status: 206, start, end }
}
