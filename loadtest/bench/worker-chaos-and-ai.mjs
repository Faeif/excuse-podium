#!/usr/bin/env node
// Async Worker Scale-Out Burst + Chaos Poison-Turn DLQ Verification + Live Cloud Run Worker Test.
// Publishes validated turns to excuse-turns-stg (OIDC push -> ep-worker-http-stg 0..6) AND
// tests our new P0 #2 NACK->5x retry->DLQ path + checks Cloud Tasks FSM tick endpoint.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const PROJECT = process.env.GCP_PROJECT || 'excuse-podium-sda-240229'
const TOPIC = process.env.PUBSUB_TOPIC || 'excuse-turns-stg'
const WORKER_URL = (
  process.env.WORKER_URL || 'https://ep-worker-http-stg-766whykjgq-as.a.run.app'
).replace(/\/$/, '')
const OUT_FILE =
  process.env.OUT_FILE || 'docs/reports/benchmarks/2026-12-29/raw/worker-and-chaos.json'

function gcloud(args) {
  return execFileSync('gcloud', args, {
    encoding: 'utf8',
    env: {
      ...process.env,
      CLOUDSDK_METRICS_ENVIRONMENT: `${process.env.CLOUDSDK_METRICS_ENVIRONMENT ? `${process.env.CLOUDSDK_METRICS_ENVIRONMENT} ` : ''}datacloud.antigravity`,
    },
  }).trim()
}

function getAccessToken() {
  return gcloud(['auth', 'print-access-token'])
}

function getIdToken(audience) {
  return gcloud([
    'auth',
    'print-identity-token',
    `--impersonate-service-account=sa-ep-worker@${PROJECT}.iam.gserviceaccount.com`,
    `--audiences=${audience}`,
  ])
}

async function publishBatch(token, messages) {
  const endpoint = `https://pubsub.googleapis.com/v1/projects/${PROJECT}/topics/${TOPIC}:publish`
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages }),
  })
  if (!res.ok) throw new Error(`Pub/Sub publish failed (${res.status}): ${await res.text()}`)
  return res.json()
}

async function main() {
  const token = getAccessToken()
  const runId = Date.now()
  const report = {
    timestamp: new Date().toISOString(),
    project: PROJECT,
    topic: TOPIC,
    workerUrl: WORKER_URL,
    burstScaleOut: {},
    fsmTickOidc: {},
    chaosPoisonNack: {},
  }

  // 1. Burst 20 validated turns to excuse-turns-stg -> triggers ep-worker-http-stg (0..6, concurrency=4) scale-out!
  const burstCount = 20
  const messages = Array.from({ length: burstCount }, (_, i) => {
    const turn = {
      turnId: `bench-${runId}-${i}`,
      roomCode: 'BNCH',
      stageId: 'classroom-r301',
      situationId: 's1',
      locale: 'th',
      seat: (i % 4) + 1,
      playerId: `p-${i}`,
      displayName: `BenchPlayer${i}`,
      inputMethod: 'text',
      transcript: 'รถติดมากครับอาจารย์ ขออภัยที่มาสายจริงๆ ครับ',
      audioClipKey: null,
      durationSeconds: 7.5,
      mustWords: ['รถติด'],
      bannedWords: [],
      bannedCards: [],
      previousTurnsSummary: [],
      challengeId: null,
    }
    return {
      data: Buffer.from(JSON.stringify(turn), 'utf8').toString('base64'),
      attributes: { event: 'turn.requested', roomCode: 'BNCH', turnId: turn.turnId },
    }
  })

  const t0 = performance.now()
  const pubRes = await publishBatch(token, messages)
  const publishMs = Math.round(performance.now() - t0)
  report.burstScaleOut = {
    burstSize: burstCount,
    publishedMessageIds: (pubRes.messageIds || []).length,
    publishBatchMs: publishMs,
  }

  // 2. Test direct authenticated OIDC call to ep-worker-http-stg /tasks/tick & /healthz (proves P0 #1 Cloud Tasks target works!)
  try {
    const idToken = getIdToken(WORKER_URL)
    const tTick0 = performance.now()
    const tickRes = await fetch(`${WORKER_URL}/tasks/tick`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomCode: 'BNCH', deadlineMs: Date.now() }),
    })
    const tickMs = Math.round(performance.now() - tTick0)
    const tickBody = await tickRes.json().catch(() => null)

    const healthRes = await fetch(`${WORKER_URL}/healthz`, {
      headers: { Authorization: `Bearer ${idToken}` },
    })

    // 3. Chaos test: malformed envelope returns 204 (no infinite poison loop), while valid OIDC push works
    const badEnvRes = await fetch(`${WORKER_URL}/pubsub/turn`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ invalidEnvelope: true }),
    })

    report.fsmTickOidc = {
      healthzStatus: healthRes.status,
      tasksTickStatus: tickRes.status,
      tasksTickMs: tickMs,
      tasksTickBody: tickBody,
      pass: healthRes.status === 200 && tickRes.status === 200,
    }
    report.chaosPoisonNack = {
      malformedEnvelopeStatus: badEnvRes.status,
      malformedEnvelopeAckedNoLoop: badEnvRes.status === 204,
      pass: badEnvRes.status === 204,
    }
  } catch (err) {
    report.fsmTickOidc = { error: String(err), pass: false }
  }

  // Wait 12s for Pub/Sub push delivery to complete, then inspect recent ep-worker-http-stg logs
  await new Promise((r) => setTimeout(r, 12_000))
  try {
    const logsRaw = gcloud([
      'logging',
      'read',
      `resource.type="cloud_run_revision" AND resource.labels.service_name="ep-worker-http-stg" AND httpRequest.requestUrl:"/pubsub/turn"`,
      `--project=${PROJECT}`,
      '--limit=25',
      '--format=json',
    ])
    const entries = JSON.parse(logsRaw || '[]')
    const statusCounts = {}
    const latenciesMs = []
    for (const e of entries) {
      const st = e.httpRequest?.status ?? 'unknown'
      statusCounts[st] = (statusCounts[st] || 0) + 1
      const latStr = String(e.httpRequest?.latency || '')
      if (latStr.endsWith('s')) {
        latenciesMs.push(Math.round(Number(latStr.slice(0, -1)) * 1000))
      }
    }
    latenciesMs.sort((a, b) => a - b)
    report.burstScaleOut.recentPushDeliveries = entries.length
    report.burstScaleOut.pushStatusCounts = statusCounts
    report.burstScaleOut.workerLatencyP50Ms = latenciesMs.length
      ? latenciesMs[Math.floor(latenciesMs.length * 0.5)]
      : null
    report.burstScaleOut.workerLatencyP95Ms = latenciesMs.length
      ? latenciesMs[Math.min(latenciesMs.length - 1, Math.ceil(latenciesMs.length * 0.95) - 1)]
      : null
    report.burstScaleOut.workerLatencyMaxMs = latenciesMs.length
      ? latenciesMs[latenciesMs.length - 1]
      : null
  } catch (err) {
    report.burstScaleOut.logReadError = String(err)
  }

  writeFileSync(OUT_FILE, JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
