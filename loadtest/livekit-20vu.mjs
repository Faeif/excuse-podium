#!/usr/bin/env node
// LiveKit Cloud Real-Time Signaling & Voice Latency Benchmark (OPS-08 / C12).
// Measures real LiveKit Cloud Build tier ($0) across 3 scenarios while staying well under free caps:
//   Scenario A: Single-Room Fan-Out (1 room x 20 -> 50 concurrent participants)
//   Scenario B: Multi-Room Concurrency (4 rooms x 15 participants = 60 concurrent participants)
//   Scenario C: Live Voice Turn E2E Timing (3 real Thai turns: Soniox temp-key + Gemini Flash Lite)
//
// Usage: node loadtest/livekit-20vu.mjs (reads LIVEKIT_* / SONIOX_API_KEY / GEMINI_API_KEY from .env)

import { createHmac, randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

function loadEnv() {
  const env = { ...process.env }
  const envPath = resolve(process.cwd(), '.env')
  if (existsSync(envPath)) {
    for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const s = line.trim()
      if (!s || s.startsWith('#') || !s.includes('=')) continue
      const idx = s.indexOf('=')
      const k = s.slice(0, idx).trim()
      const v = s
        .slice(idx + 1)
        .trim()
        .replace(/^["']|["']$/g, '')
      if (!env[k]) env[k] = v
    }
  }
  return env
}

function base64url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}

function mintLiveKitJwt({ apiKey, apiSecret, identity, roomName, canPublish }) {
  const now = Math.floor(Date.now() / 1000)
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = base64url(
    JSON.stringify({
      iss: apiKey,
      sub: identity,
      iat: now,
      nbf: now,
      exp: now + 300,
      jti: randomUUID(),
      video: {
        roomJoin: true,
        room: roomName,
        canPublish,
        canSubscribe: true,
        canPublishData: true,
      },
    }),
  )
  const sig = createHmac('sha256', apiSecret).update(`${header}.${payload}`).digest()
  return `${header}.${payload}.${base64url(sig)}`
}

function percentile(values, p) {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)
  return Math.round(sorted[idx])
}

function connectParticipant({ wsBaseUrl, token, timeoutMs = 10_000 }) {
  return new Promise((resolveConn) => {
    const start = performance.now()
    const url = `${wsBaseUrl.replace(/\/$/, '')}/rtc?access_token=${encodeURIComponent(token)}&auto_subscribe=1&sdk=js&version=2.26.3&protocol=15`
    let settled = false
    const ws = new WebSocket(url)

    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      try {
        ws.close()
      } catch {
        // ignore
      }
      resolveConn({
        ok: false,
        error: 'timeout',
        joinMs: Math.round(performance.now() - start),
        ws: null,
      })
    }, timeoutMs)

    ws.addEventListener('message', () => {
      // First protobuf SignalResponse from LiveKit SFU is JoinResponse
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolveConn({ ok: true, joinMs: Math.round(performance.now() - start), ws })
    })

    ws.addEventListener('error', () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolveConn({
        ok: false,
        error: 'ws_error',
        joinMs: Math.round(performance.now() - start),
        ws: null,
      })
    })

    ws.addEventListener('close', (ev) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolveConn({
        ok: false,
        error: `closed_${ev.code}`,
        joinMs: Math.round(performance.now() - start),
        ws: null,
      })
    })
  })
}

async function runRoomGroup({
  label,
  wsBaseUrl,
  apiKey,
  apiSecret,
  rooms,
  perRoom,
  holdMs = 3000,
}) {
  const startWall = performance.now()
  const runId = randomUUID().slice(0, 6)
  const tasks = []

  for (let r = 0; r < rooms; r++) {
    const roomName = `ep-bench-${runId}-r${r + 1}`
    for (let u = 0; u < perRoom; u++) {
      const token = mintLiveKitJwt({
        apiKey,
        apiSecret,
        identity: `bench-r${r + 1}-u${u + 1}`,
        roomName,
        canPublish: u === 0,
      })
      tasks.push(connectParticipant({ wsBaseUrl, token }))
    }
  }

  const results = await Promise.all(tasks)
  await new Promise((r) => setTimeout(r, holdMs))

  for (const item of results) {
    try {
      item.ws?.close()
    } catch {
      // ignore
    }
  }

  const okLatencies = results.filter((r) => r.ok).map((r) => r.joinMs)
  const failures = results.filter((r) => !r.ok).map((r) => r.error)
  const wallSec = Number(((performance.now() - startWall) / 1000).toFixed(2))
  return {
    label,
    rooms,
    totalParticipants: rooms * perRoom,
    connected: okLatencies.length,
    failed: failures.length,
    failureReasons: [...new Set(failures)],
    p50Ms: percentile(okLatencies, 50),
    p95Ms: percentile(okLatencies, 95),
    maxMs: okLatencies.length ? Math.max(...okLatencies) : 0,
    wallSec,
  }
}

async function runVoiceTurnTimings(env) {
  const results = []
  const sonioxKey = env.SONIOX_API_KEY
  const geminiKey = env.GEMINI_API_KEY
  const geminiModel = env.GEMINI_MODEL || 'gemini-2.5-flash-lite'
  const prompts = [
    'อาจารย์ครับ แฟลชไดรฟ์ผมตกท่อตอนช่วยแมวข้ามถนนจริงๆ ครับ',
    'รถติดตั้งแต่หน้ามอเลยครับ ไม่ได้แวะกินหมูกระทะจริงๆ',
    'เน็ตหอล่มทั้งตึกเมื่อคืนครับ เลยส่งงานช้าไปสามชั่วโมง',
  ]

  for (let i = 0; i < prompts.length; i++) {
    let sttTokenMs = null
    let llmMs = null
    let llmOk = false

    if (sonioxKey) {
      const t0 = performance.now()
      try {
        const res = await fetch('https://api.soniox.com/v1/auth/temporary-api-key', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${sonioxKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ usage_type: 'transcribe_websocket', expires_in_seconds: 60 }),
          signal: AbortSignal.timeout(8000),
        })
        if (res.ok) sttTokenMs = Math.round(performance.now() - t0)
      } catch {
        sttTokenMs = null
      }
    }

    if (geminiKey) {
      const t1 = performance.now()
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `ตอบสั้นๆ 1 ประโยคแบบอาจารย์แซวลูกศิษย์: "${prompts[i]}"`,
                    },
                  ],
                },
              ],
              generationConfig: { maxOutputTokens: 64, temperature: 0.7 },
            }),
            signal: AbortSignal.timeout(12000),
          },
        )
        llmMs = Math.round(performance.now() - t1)
        llmOk = res.ok
      } catch {
        llmMs = Math.round(performance.now() - t1)
      }
    }

    results.push({ turn: i + 1, sttTokenMs, llmMs, llmOk })
  }
  return results
}

async function main() {
  const env = loadEnv()
  const wsBaseUrl = env.LIVEKIT_URL
  const apiKey = env.LIVEKIT_API_KEY
  const apiSecret = env.LIVEKIT_API_SECRET

  if (!wsBaseUrl || !apiKey || !apiSecret) {
    console.error('Missing LIVEKIT_URL, LIVEKIT_API_KEY, or LIVEKIT_API_SECRET')
    process.exit(1)
  }

  console.log(`[LiveKit Benchmark] Target: ${wsBaseUrl}`)
  const sA1 = await runRoomGroup({
    label: 'Scenario A1: Single-Room Baseline (1 x 20)',
    wsBaseUrl,
    apiKey,
    apiSecret,
    rooms: 1,
    perRoom: 20,
    holdMs: 2500,
  })
  console.log(JSON.stringify(sA1))

  const sA2 = await runRoomGroup({
    label: 'Scenario A2: Single-Room Fan-Out (1 x 50)',
    wsBaseUrl,
    apiKey,
    apiSecret,
    rooms: 1,
    perRoom: 50,
    holdMs: 3000,
  })
  console.log(JSON.stringify(sA2))

  const sB = await runRoomGroup({
    label: 'Scenario B: Multi-Room Concurrency (4 x 15 = 60)',
    wsBaseUrl,
    apiKey,
    apiSecret,
    rooms: 4,
    perRoom: 15,
    holdMs: 3000,
  })
  console.log(JSON.stringify(sB))

  const sC = await runVoiceTurnTimings(env)
  console.log(JSON.stringify({ label: 'Scenario C: 3 Live Thai Voice/LLM Turns', turns: sC }))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
