#!/usr/bin/env node
// Controlled Real-AI Micro-Benchmark (~$0.08 max spend).
// Measures real Gemini/OpenRouter 3x Parallel Judge LLM + TTS E2E latency on ep-worker-http-stg,
// real Soniox STT ephemeral key minting latency, and GCS/Solo TTS Cache Miss vs Cache Hit ($0).
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const PROJECT = process.env.GCP_PROJECT || 'excuse-podium-sda-240229'
const TOPIC = process.env.PUBSUB_TOPIC || 'excuse-turns-stg'
const WEB_BASE = (process.env.WEB_URL || 'https://ep-web-stg-766whykjgq-as.a.run.app').replace(
  /\/$/,
  '',
)
const OUT_FILE =
  process.env.OUT_FILE || 'docs/reports/benchmarks/2026-12-29/raw/real-ai-microbench.json'

function gcloud(args) {
  return execFileSync('gcloud', args, {
    encoding: 'utf8',
    env: {
      ...process.env,
      CLOUDSDK_METRICS_ENVIRONMENT: `${process.env.CLOUDSDK_METRICS_ENVIRONMENT ? `${process.env.CLOUDSDK_METRICS_ENVIRONMENT} ` : ''}datacloud.antigravity`,
    },
  }).trim()
}

async function main() {
  const cfgRes = await fetch(`${WEB_BASE}/api/config`)
  const cfg = await cfgRes.json()
  if (cfg?.modes?.llm === 'mock') {
    throw new Error(`Expected live LLM_MODE=auto, got: ${JSON.stringify(cfg?.modes)}`)
  }

  const report = {
    timestamp: new Date().toISOString(),
    modes: cfg.modes,
    sonioxMint: [],
    soloTtsCache: {},
    workerRealAiTurns: {},
  }

  // 1. Create a real room & player token -> Measure real Soniox Ephemeral Key Minting (3 calls via /api/rooms/:code/voice/temp-key)
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`
  const su = await fetch(`${WEB_BASE}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: WEB_BASE },
    body: JSON.stringify({
      name: 'AI Bench Host',
      email: `ep.ai.${suffix}@gmail.com`,
      password: `EpAiBench!9z#${suffix}`,
    }),
  })
  const cookies = su.headers.getSetCookie?.() ?? [su.headers.get('set-cookie') || '']
  const cookieHeader = cookies
    .filter(Boolean)
    .map((c) => c.split(';')[0])
    .join('; ')

  const storiesRes = await fetch(`${WEB_BASE}/api/catalog`)
  const catalog = await storiesRes.json()
  const firstStorySlug =
    catalog?.items?.[0]?.id || catalog?.stories?.[0]?.slug || catalog?.stories?.[0]?.id || null
  if (firstStorySlug && cookieHeader) {
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now()
      const res = await fetch(`${WEB_BASE}/api/solo/${firstStorySlug}/mic`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: WEB_BASE, Cookie: cookieHeader },
        body: JSON.stringify({ locale: 'th' }),
      })
      const ms = Math.round(performance.now() - t0)
      const body = await res.json().catch(() => ({}))
      report.sonioxMint.push({
        attempt: i + 1,
        status: res.status,
        latencyMs: ms,
        hasTempKey: Boolean(body?.tempApiKey && body.tempApiKey !== 'mock-temp-key'),
      })
    }

    // 2. Solo story initial turn -> capture signed voice token, fetch twice to measure Cache Miss vs Hit
    const startRes = await fetch(`${WEB_BASE}/api/solo/${firstStorySlug}`, {
      headers: { Origin: WEB_BASE, Cookie: cookieHeader },
    })
    if (startRes.ok) {
      const storyData = await startRes.json().catch(() => null)
      const beats = storyData?.beats || storyData?.opening?.beats || []
      const voiceBeat = beats.find((b) => typeof b?.voice === 'string' && b.voice.length > 0)
      if (voiceBeat?.voice) {
        const voiceUrl = voiceBeat.voice.startsWith('http')
          ? voiceBeat.voice
          : `${WEB_BASE}${voiceBeat.voice}`
        const tMiss0 = performance.now()
        const rMiss = await fetch(voiceUrl)
        const missBytes = (await rMiss.arrayBuffer()).byteLength
        const missMs = Math.round(performance.now() - tMiss0)

        const tHit0 = performance.now()
        const rHit = await fetch(voiceUrl)
        const hitBytes = (await rHit.arrayBuffer()).byteLength
        const hitMs = Math.round(performance.now() - tHit0)

        report.soloTtsCache = {
          storySlug: firstStorySlug,
          missStatus: rMiss.status,
          missLatencyMs: missMs,
          missBytes,
          hitStatus: rHit.status,
          hitLatencyMs: hitMs,
          hitBytes,
          speedupFactor: hitMs > 0 ? Math.round((missMs / hitMs) * 10) / 10 : null,
        }
      }
    }
  }

  // 3. Publish 3 real Thai student excuse turns to excuse-turns-stg -> ep-worker-http-stg (real 3x Judge LLM + TTS!)
  const token = gcloud(['auth', 'print-access-token'])
  const runId = Date.now()
  const samples = [
    'รถติดตรงแยกคอหงส์หนักมากครับอาจารย์ ฝนตกน้ำท่วมขังเลยมาช้าไปสิบนาที',
    'เมื่อคืนไฟหอพักดับตอนตีสองครับอาจารย์ โน้ตบุ๊กแบตหมดส่งสไลด์ไม่ทันเลยต้องวิ่งมาส่งเอง',
    'แมวที่หอเผลอกดปิดนาฬิกาปลุกครับอาจารย์ ผมรีบวิ่งฝ่าแดดจากหน้ามอมาห้อง R301 สุดชีวิตเลยครับ',
  ]
  const messages = samples.map((transcript, i) => {
    const turn = {
      turnId: `realai-${runId}-${i}`,
      roomCode: 'R327',
      stageId: 'classroom-r301',
      situationId: 's1',
      locale: 'th',
      seat: i + 1,
      playerId: `real-p-${i}`,
      displayName: `นักศึกษา${i + 1}`,
      inputMethod: 'voice',
      transcript,
      audioClipKey: null,
      durationSeconds: 9.2,
      mustWords: ['อาจารย์'],
      bannedWords: [],
      bannedCards: [],
      previousTurnsSummary: [],
      challengeId: null,
    }
    return {
      data: Buffer.from(JSON.stringify(turn), 'utf8').toString('base64'),
      attributes: { event: 'turn.requested', roomCode: 'R327', turnId: turn.turnId },
    }
  })

  const pubStart = Date.now()
  const pubRes = await fetch(
    `https://pubsub.googleapis.com/v1/projects/${PROJECT}/topics/${TOPIC}:publish`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages }),
    },
  )
  if (!pubRes.ok) throw new Error(`Publish real AI turns failed: ${pubRes.status}`)
  const pubJson = await pubRes.json()

  // Wait 25s for real LLM + TTS execution on ep-worker-http-stg
  await new Promise((r) => setTimeout(r, 25_000))
  const startIso = new Date(pubStart - 5_000).toISOString()
  const logsRaw = gcloud([
    'logging',
    'read',
    `resource.type="cloud_run_revision" AND resource.labels.service_name="ep-worker-http-stg" AND httpRequest.requestUrl:"/pubsub/turn" AND timestamp>="${startIso}"`,
    `--project=${PROJECT}`,
    '--limit=10',
    '--format=json',
  ])
  const entries = JSON.parse(logsRaw || '[]')
  const latenciesMs = entries
    .map((e) => {
      const s = String(e.httpRequest?.latency || '')
      return s.endsWith('s') ? Math.round(Number(s.slice(0, -1)) * 1000) : null
    })
    .filter((v) => v !== null)
    .sort((a, b) => a - b)

  report.workerRealAiTurns = {
    publishedCount: (pubJson.messageIds || []).length,
    completedCount: entries.length,
    statuses: entries.reduce((acc, e) => {
      const st = e.httpRequest?.status ?? 'unknown'
      acc[st] = (acc[st] || 0) + 1
      return acc
    }, {}),
    latenciesMs,
    p50Ms: latenciesMs.length ? latenciesMs[Math.floor(latenciesMs.length * 0.5)] : null,
    p95Ms: latenciesMs.length ? latenciesMs[latenciesMs.length - 1] : null,
    sloTargetMs: 15_000,
    passSlo: latenciesMs.length > 0 && latenciesMs[latenciesMs.length - 1] < 15_000,
  }

  writeFileSync(OUT_FILE, JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
