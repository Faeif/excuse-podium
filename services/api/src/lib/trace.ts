import { randomBytes } from 'node:crypto'

export type TraceContext = {
  traceId: string
  spanId: string
  flags: string
  traceparent: string
}

const TRACEPARENT_RE = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/i
const ALL_ZERO_TRACE = '00000000000000000000000000000000'
const ALL_ZERO_SPAN = '0000000000000000'

export function parseTraceparent(header: string | undefined): TraceContext | null {
  if (!header) return null
  const match = TRACEPARENT_RE.exec(header.trim())
  if (!match) return null
  const traceId = (match[1] ?? '').toLowerCase()
  const spanId = (match[2] ?? '').toLowerCase()
  const flags = (match[3] ?? '').toLowerCase()
  if (traceId === ALL_ZERO_TRACE || spanId === ALL_ZERO_SPAN) return null
  return {
    traceId,
    spanId,
    flags,
    traceparent: `00-${traceId}-${spanId}-${flags}`,
  }
}

export function buildChildTraceparent(traceId: string, flags = '01'): TraceContext {
  const spanId = randomBytes(8).toString('hex')
  return {
    traceId,
    spanId,
    flags,
    traceparent: `00-${traceId}-${spanId}-${flags}`,
  }
}

export function resolveTraceContext(incomingHeader: string | undefined): TraceContext {
  const parsed = parseTraceparent(incomingHeader)
  if (parsed) {
    return buildChildTraceparent(parsed.traceId, parsed.flags)
  }
  const traceId = randomBytes(16).toString('hex')
  return buildChildTraceparent(traceId, '01')
}
