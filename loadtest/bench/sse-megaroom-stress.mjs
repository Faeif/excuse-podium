#!/usr/bin/env node
// Real Long-Lived SSE Fan-Out, Broadcast Latency, Vote Coalescing & Reconnect Storm Benchmark.
// Connects N concurrent real HTTP SSE streams to /api/rooms/:code/stream, fires broadcast events,
// measures E2E delivery latency + Nginx limit_conn ceiling, triggers 100% Wi-Fi drop reconnect storm,
// and writes raw JSON metrics for charting.
import { writeFileSync } from 'node:fs'

const BASE = (process.env.TARGET_URL || 'https://ep-web-stg-766whykjgq-as.a.run.app').replace(
  /\/$/,
  '',
)
const OUT_FILE = process.env.OUT_FILE || 'docs/reports/benchmarks/2026-12-29/raw/sse-stress.json'
const TIERS = (process.env.SSE_TIERS || '30,100,180').split(',').map(Number)

function pct(arr, p) {
  if (!arr.length) return null
  const s = [...arr].sort((a, b) => a - b)
  const idx = Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)
  return Math.round(s[idx] * 10) / 10
}

async function createBenchRoom() {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`
  const email = `ep.sse.${suffix}@gmail.com`
  const password = `EpSseBench!9z#${suffix}`
  const signUp = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE },
    body: JSON.stringify({ name: 'SSE Bench Host', email, password }),
  })
  if (!signUp.ok) throw new Error(`signUp failed: ${signUp.status} ${await signUp.text()}`)
  const cookies = signUp.headers.getSetCookie?.() ?? [signUp.headers.get('set-cookie') || '']
  const cookieHeader = cookies
    .filter(Boolean)
    .map((c) => c.split(';')[0])
    .join('; ')

  const created = await fetch(`${BASE}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: cookieHeader },
    body: JSON.stringify({ stageId: 'classroom-r301' }),
  })
  if (!created.ok) throw new Error(`create room failed: ${created.status} ${await created.text()}`)
  const room = await created.json()
  const roomCode = room.roomCode || room.code

  // Join 3 actors to obtain player tokens (and rotate actors to respect MAX_SSE_PER_ACTOR=4)
  const players = []
  for (let i = 0; i < 60; i++) {
    const res = await fetch(`${BASE}/api/rooms/${roomCode}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE },
      body: JSON.stringify({
        displayName: `SseU${i}`,
        preferredRole: i === 0 ? 'defendant' : 'jury',
      }),
    })
    if (res.status === 429) break
    if (res.ok) {
      const body = await res.json()
      if (body.playerToken) players.push(body.playerToken)
    }
  }
  return { roomCode, cookieHeader, players }
}

async function openSseClient(roomCode, token, onEvent) {
  const controller = new AbortController()
  const t0 = performance.now()
  const url = `${BASE}/api/rooms/${roomCode}/stream?token=${encodeURIComponent(token)}`
  try {
    const res = await fetch(url, {
      headers: { Accept: 'text/event-stream', Origin: BASE },
      signal: controller.signal,
    })
    const connectMs = performance.now() - t0
    if (res.status !== 200 || !res.body) {
      return { ok: false, status: res.status, connectMs, controller, gotSnapshot: false }
    }
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buf = ''
    let gotSnapshot = false
    let snapshotResolve
    const snapshotPromise = new Promise((r) => {
      snapshotResolve = r
    })

    ;(async () => {
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          buf += decoder.decode(value, { stream: true })
          const frames = buf.split('\n\n')
          buf = frames.pop() ?? ''
          for (const frame of frames) {
            const dataLine = frame.split('\n').find((l) => l.startsWith('data:'))
            if (!dataLine) continue
            try {
              const ev = JSON.parse(dataLine.slice(5).trim())
              if (ev.type === 'room.snapshot' && !gotSnapshot) {
                gotSnapshot = true
                snapshotResolve(performance.now() - t0)
              }
              onEvent?.(ev, performance.now())
            } catch {}
          }
        }
      } catch {}
    })()

    const snapshotMs = await Promise.race([
      snapshotPromise,
      new Promise((r) => setTimeout(() => r(null), 6000)),
    ])
    return {
      ok: true,
      status: 200,
      connectMs,
      snapshotMs,
      gotSnapshot: snapshotMs !== null,
      controller,
    }
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: String(err),
      connectMs: performance.now() - t0,
      controller,
    }
  }
}

async function runTier(roomCode, players, targetConns) {
  const eventsSeen = { comments: 0, reactions: 0, broadcastLatencies: [] }
  let markerSentAt = 0
  let markerText = ''
  const receivedMarker = new Set()

  // Connect in waves of 20 to avoid synthetic client socket spike while reaching steady-state N
  const clients = []
  const statuses = {}
  const connectTimes = []
  const snapshotTimes = []

  for (let i = 0; i < targetConns; i += 20) {
    const batch = []
    for (let j = i; j < Math.min(i + 20, targetConns); j++) {
      const token = players[j % players.length]
      const clientId = j
      batch.push(
        openSseClient(roomCode, token, (ev, recvTs) => {
          if (ev.type === 'comment.posted') {
            eventsSeen.comments++
            if (markerText && ev.text === markerText && !receivedMarker.has(clientId)) {
              receivedMarker.add(clientId)
              eventsSeen.broadcastLatencies.push(recvTs - markerSentAt)
            }
          } else if (ev.type === 'reaction.burst') {
            eventsSeen.reactions++
          }
        }),
      )
    }
    const resBatch = await Promise.all(batch)
    for (const c of resBatch) {
      statuses[c.status] = (statuses[c.status] || 0) + 1
      if (c.ok) {
        clients.push(c)
        connectTimes.push(c.connectMs)
        if (c.snapshotMs !== null) snapshotTimes.push(c.snapshotMs)
      }
    }
  }

  // Fire 10 reaction burst events to measure coalescing + 1 comment marker for exact E2E broadcast latency
  markerText = `bench-marker-${targetConns}-${Date.now()}`
  const tok = players[0]
  const reactBurstPromises = []
  for (let k = 0; k < 10; k++) {
    reactBurstPromises.push(
      fetch(`${BASE}/api/rooms/${roomCode}/react`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tok}`,
          'Content-Type': 'application/json',
          Origin: BASE,
        },
        body: JSON.stringify({ stickerId: 'cap-stamp' }),
      }).then((r) => r.status),
    )
  }
  const reactStatuses = await Promise.all(reactBurstPromises)

  markerSentAt = performance.now()
  const commentRes = await fetch(`${BASE}/api/rooms/${roomCode}/comments`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', Origin: BASE },
    body: JSON.stringify({ text: markerText }),
  })
  await new Promise((r) => setTimeout(r, 1500))

  // Trigger 100% Wi-Fi drop reconnect storm on all connected clients
  for (const c of clients) c.controller.abort()
  await new Promise((r) => setTimeout(r, 400))

  const reconnectStart = performance.now()
  const reconnectCount = Math.min(clients.length, 60)
  const reconnectBatch = await Promise.all(
    Array.from({ length: reconnectCount }, (_, idx) =>
      openSseClient(roomCode, players[idx % players.length], null),
    ),
  )
  const reconnectTotalMs = Math.round(performance.now() - reconnectStart)
  const reconnectOk = reconnectBatch.filter((c) => c.ok && c.gotSnapshot).length
  const reconnectSnapMs = reconnectBatch
    .filter((c) => c.snapshotMs !== null)
    .map((c) => c.snapshotMs)
  for (const c of reconnectBatch) c.controller.abort()

  return {
    targetConns,
    connectedOk: clients.length,
    statuses,
    connectP50Ms: pct(connectTimes, 50),
    connectP95Ms: pct(connectTimes, 95),
    snapshotP50Ms: pct(snapshotTimes, 50),
    snapshotP95Ms: pct(snapshotTimes, 95),
    commentPostStatus: commentRes.status,
    broadcastDeliveredClients: receivedMarker.size,
    broadcastDeliveryPct: clients.length
      ? Math.round((receivedMarker.size / clients.length) * 1000) / 10
      : 0,
    broadcastE2eP50Ms: pct(eventsSeen.broadcastLatencies, 50),
    broadcastE2eP95Ms: pct(eventsSeen.broadcastLatencies, 95),
    broadcastE2eMaxMs: pct(eventsSeen.broadcastLatencies, 100),
    reactionBurstSent: 10,
    reactionStatuses: reactStatuses.reduce((acc, s) => {
      acc[s] = (acc[s] || 0) + 1
      return acc
    }, {}),
    reactionFramesDelivered: eventsSeen.reactions,
    reconnectStormAttempted: reconnectCount,
    reconnectStormRecovered: reconnectOk,
    reconnectStormP95Ms: pct(reconnectSnapMs, 95),
    reconnectStormTotalMs: reconnectTotalMs,
  }
}

async function main() {
  console.log(`[SSE Bench] Target: ${BASE}, Tiers: ${TIERS.join(', ')}`)
  const cfg = await (await fetch(`${BASE}/api/config`)).json()
  if (cfg?.modes?.llm !== 'mock' || cfg?.modes?.voice !== 'mock') {
    throw new Error(`ABORT: target not in mock mode: ${JSON.stringify(cfg?.modes)}`)
  }

  const { roomCode, cookieHeader, players } = await createBenchRoom()
  console.log(`[SSE Bench] Created room ${roomCode} with ${players.length} pre-joined actors`)

  const results = []
  try {
    for (const tier of TIERS) {
      console.log(`[SSE Bench] Running tier ${tier} concurrent SSE streams...`)
      const res = await runTier(roomCode, players, tier)
      console.log(JSON.stringify(res, null, 2))
      results.push(res)
      await new Promise((r) => setTimeout(r, 2000))
    }
  } finally {
    await fetch(`${BASE}/api/rooms/${roomCode}/phase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: cookieHeader },
      body: JSON.stringify({ kind: 'close' }),
    }).catch(() => {})
  }

  const report = {
    timestamp: new Date().toISOString(),
    target: BASE,
    preJoinedActors: players.length,
    tiers: results,
  }
  writeFileSync(OUT_FILE, JSON.stringify(report, null, 2))
  console.log(`[SSE Bench] Saved raw metrics to ${OUT_FILE}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
