#!/usr/bin/env node
// Live Staff-SWE Active Security (6 Cases) + Atomic Concurrency Race + W3C traceparent Proof.
import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'

const WEB_BASE = (process.env.WEB_URL || 'https://ep-web-stg-766whykjgq-as.a.run.app').replace(
  /\/$/,
  '',
)
const API_BASE = (process.env.API_URL || 'https://ep-api-stg-766whykjgq-as.a.run.app').replace(
  /\/$/,
  '',
)
const WORKER_BASE = (
  process.env.WORKER_URL || 'https://ep-worker-http-stg-766whykjgq-as.a.run.app'
).replace(/\/$/, '')
const OUT_FILE =
  process.env.OUT_FILE || 'docs/reports/benchmarks/2026-12-29/raw/security-and-race.json'

async function signUpHost(tag) {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`
  const res = await fetch(`${WEB_BASE}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: WEB_BASE },
    body: JSON.stringify({
      name: `SecHost ${tag}`,
      email: `ep.sec.${tag}.${suffix}@gmail.com`,
      password: `EpSecTest!9z#${suffix}`,
    }),
  })
  if (!res.ok) throw new Error(`host signup failed: ${res.status} ${await res.text()}`)
  const cookies = res.headers.getSetCookie?.() ?? [res.headers.get('set-cookie') || '']
  const cookie = cookies
    .filter(Boolean)
    .map((c) => c.split(';')[0])
    .join('; ')
  return { cookie }
}

async function createRoom(cookie) {
  const res = await fetch(`${WEB_BASE}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: WEB_BASE, Cookie: cookie },
    body: JSON.stringify({ stageId: 'classroom-r301' }),
  })
  if (!res.ok) throw new Error(`createRoom failed: ${res.status}`)
  const body = await res.json()
  return body.roomCode || body.code
}

async function main() {
  const report = {
    timestamp: new Date().toISOString(),
    targets: { web: WEB_BASE, api: API_BASE, worker: WORKER_BASE },
    security: {},
    raceConditions: {},
    tracing: {},
  }

  // SEC-1: Private OIDC Worker Auth Bypass
  const wNoAuth = await fetch(`${WORKER_BASE}/pubsub/turn`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { data: 'e30=' } }),
  })
  const wForged = await fetch(`${WORKER_BASE}/tasks/tick`, {
    method: 'POST',
    headers: { 'X-Worker-Push-Secret': 'forged-secret', Authorization: 'Bearer forged.jwt.token' },
  })
  report.security.oidcWorkerBypass = {
    pubsubTurnNoAuthStatus: wNoAuth.status,
    tasksTickForgedStatus: wForged.status,
    pass: [401, 403].includes(wNoAuth.status) && [401, 403].includes(wForged.status),
  }

  // SEC-2: Direct API Proxy-Secret & IP/Region Spoofing
  const spoofPacks = await fetch(`${API_BASE}/api/billing/catalog`, {
    headers: {
      'X-Real-IP': '1.2.3.4',
      'X-Client-Region': 'US',
      'X-EP-Proxy-Secret': 'wrong-secret',
    },
  })
  const spoofBody = await spoofPacks.json().catch(() => ({}))
  report.security.proxySpoofCheck = {
    status: spoofPacks.status,
    returnedRegion: spoofBody?.detectedRegion ?? null,
    returnedCurrency: spoofBody?.currency ?? null,
    // Without verified proxy secret, X-Client-Region: US must be ignored (not spoofed to US)
    ignoredSpoofedRegion: spoofBody?.detectedRegion !== 'US',
    pass: spoofPacks.status === 200 && spoofBody?.detectedRegion !== 'US',
  }

  // SEC-3: Web Push Internal Dispatch Auth (Unauth + Forged Bearer)
  const pushNoAuth = await fetch(`${WEB_BASE}/api/internal/push/dispatch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: WEB_BASE },
    body: JSON.stringify({ message: { data: 'e30=' } }),
  })
  const pushForgedJwt = await fetch(`${WEB_BASE}/api/internal/push/dispatch`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: WEB_BASE,
      Authorization: 'Bearer invalid.forged.oidc.jwt',
    },
    body: JSON.stringify({ message: { data: 'e30=' } }),
  })
  report.security.webPushDispatchAuth = {
    noAuthStatus: pushNoAuth.status,
    forgedBearerStatus: pushForgedJwt.status,
    pass: pushNoAuth.status === 401 && pushForgedJwt.status === 401,
  }

  // SEC-4: Cross-Room AuthZ Isolation (Room A token hitting Room B)
  const host = await signUpHost('iso')
  const roomA = await createRoom(host.cookie)
  const roomB = await createRoom(host.cookie)
  const joinA = await fetch(`${WEB_BASE}/api/rooms/${roomA}/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: WEB_BASE },
    body: JSON.stringify({ displayName: 'PlayerA', preferredRole: 'jury' }),
  })
  const tokenA = (await joinA.json()).playerToken

  const crossReact = await fetch(`${WEB_BASE}/api/rooms/${roomB}/react`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokenA}`,
      'Content-Type': 'application/json',
      Origin: WEB_BASE,
    },
    body: JSON.stringify({ stickerId: 'cap-stamp' }),
  })
  const crossStream = await fetch(
    `${WEB_BASE}/api/rooms/${roomB}/stream?token=${encodeURIComponent(tokenA)}`,
  )
  report.security.crossRoomIsolation = {
    crossReactStatus: crossReact.status,
    crossStreamStatus: crossStream.status,
    pass: [401, 403].includes(crossReact.status) && [401, 403].includes(crossStream.status),
  }

  // SEC-5: Boundary & Fuzzing Guards (>1MB body to /api/, path traversal media key, invalid room)
  const bigBody = 'A'.repeat(1_200_000)
  const bigRes = await fetch(`${WEB_BASE}/api/rooms/${roomA}/comments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokenA}`,
      'Content-Type': 'application/json',
      Origin: WEB_BASE,
    },
    body: JSON.stringify({ text: bigBody }),
  })
  const traversalRes = await fetch(
    `${WEB_BASE}/api/rooms/${roomA}/media/tts/..%2F..%2Fetc%2Fpasswd`,
    {
      headers: { Authorization: `Bearer ${tokenA}` },
    },
  )
  report.security.boundaryFuzzing = {
    oversizedPayloadStatus: bigRes.status,
    pathTraversalStatus: traversalRes.status,
    pass: [400, 413].includes(bigRes.status) && [400, 401, 404].includes(traversalRes.status),
  }

  // SEC-6: Strict Security & Cache Headers Audit
  const rootRes = await fetch(`${WEB_BASE}/`)
  report.security.headersAndCaching = {
    status: rootRes.status,
    xFrameOptions: rootRes.headers.get('x-frame-options'),
    xContentTypeOptions: rootRes.headers.get('x-content-type-options'),
    cspPresent: Boolean(rootRes.headers.get('content-security-policy')),
    rootCacheControl: rootRes.headers.get('cache-control'),
    pass:
      rootRes.headers.get('x-frame-options') === 'DENY' &&
      rootRes.headers.get('x-content-type-options') === 'nosniff' &&
      Boolean(rootRes.headers.get('content-security-policy')) &&
      String(rootRes.headers.get('cache-control') || '').includes('no-cache'),
  }

  // RACE-1: 25 Concurrent Defendant Joins -> Atomic Lua CAS must never assign duplicate seats!
  const raceRoom = await createRoom(host.cookie)
  const raceJoinResponses = await Promise.all(
    Array.from({ length: 25 }, (_, i) =>
      fetch(`${WEB_BASE}/api/rooms/${raceRoom}/join`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: WEB_BASE,
        },
        body: JSON.stringify({ displayName: `SeatRacer${i}`, preferredRole: 'defendant' }),
      }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) })),
    ),
  )
  const joinedDefendants = raceJoinResponses
    .filter((r) => r.status === 200 || r.status === 201)
    .map((r) => r.body?.player ?? r.body)
    .filter((p) => p && p.role === 'defendant')
  const defendantSeats = joinedDefendants.map((p) => p.seat).filter((s) => typeof s === 'number')
  const uniqueDefendantSeats = new Set(defendantSeats)
  const joinedJuryOverflow = raceJoinResponses
    .filter((r) => r.status === 200 || r.status === 201)
    .map((r) => r.body?.player ?? r.body)
    .filter((p) => p && p.role === 'jury').length
  report.raceConditions.concurrentSeatAllocationCas = {
    concurrentRequests: 25,
    statuses: raceJoinResponses.reduce((a, r) => {
      a[r.status] = (a[r.status] || 0) + 1
      return a
    }, {}),
    defendantsAssigned: joinedDefendants.length,
    uniqueDefendantSeats: uniqueDefendantSeats.size,
    duplicateSeatsDetected: defendantSeats.length - uniqueDefendantSeats.size,
    overflowedToJury: joinedJuryOverflow,
    pass:
      joinedDefendants.length >= 1 &&
      defendantSeats.length === uniqueDefendantSeats.size &&
      uniqueDefendantSeats.size <= 16,
  }

  // RACE-2: 20 Concurrent Phase Start transitions with same x-idempotency-key -> Exactly 1 seq commit!
  const startIdem = `race-start-${Date.now()}`
  const raceStartResponses = await Promise.all(
    Array.from({ length: 20 }, () =>
      fetch(`${WEB_BASE}/api/rooms/${raceRoom}/phase`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: WEB_BASE,
          Cookie: host.cookie,
          'x-idempotency-key': startIdem,
        },
        body: JSON.stringify({ kind: 'start' }),
      }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) })),
    ),
  )
  const startSeqs = new Set(
    raceStartResponses
      .filter((r) => r.status === 200)
      .map((r) => r.body?.snapshot?.seq ?? r.body?.seq)
      .filter((s) => typeof s === 'number'),
  )
  report.raceConditions.concurrentPhaseStartIdempotency = {
    concurrentRequests: 20,
    statuses: raceStartResponses.reduce((a, r) => {
      a[r.status] = (a[r.status] || 0) + 1
      return a
    }, {}),
    uniqueCommittedSeqs: [...startSeqs],
    pass: startSeqs.size === 1,
  }

  // TRACE-1: W3C traceparent E2E Propagation
  const traceId = randomBytes(16).toString('hex')
  const spanId = randomBytes(8).toString('hex')
  const sentTraceparent = `00-${traceId}-${spanId}-01`
  const tracedRes = await fetch(`${WEB_BASE}/readyz`, {
    headers: { traceparent: sentTraceparent },
  })
  const echoedTraceparent = tracedRes.headers.get('traceparent') || ''
  report.tracing.w3cTraceparent = {
    sent: sentTraceparent,
    received: echoedTraceparent,
    traceIdPreserved: echoedTraceparent.includes(traceId),
    readyzStatus: tracedRes.status,
    pass: tracedRes.status === 200 && echoedTraceparent.includes(traceId),
  }

  // Cleanup all 3 test rooms
  for (const code of [roomA, roomB, raceRoom]) {
    await fetch(`${WEB_BASE}/api/rooms/${code}/phase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: WEB_BASE, Cookie: host.cookie },
      body: JSON.stringify({ kind: 'close' }),
    }).catch(() => {})
  }

  writeFileSync(OUT_FILE, JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
