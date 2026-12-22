// Multi-Scenario k6 Gameplay Stress Suite (OPS-05 / Cat V & VI).
// HARD LOCK: verifies live /api/config reports LLM_MODE=mock & VOICE_MODE=mock ($0 AI spend).
// Scenarios (select via -e SCENARIO=baseline|megaroom|multiroom|reconnect|all):
//   1. baseline  : 1 room x 30 VUs (classroom R301 real profile)
//   2. megaroom  : 1 room x 300-500 VUs (Kahoot-style thundering herd votes & reactions)
//   3. multiroom : 20 rooms x 25 VUs = 500 VUs (horizontal Cloud Run autoscaling + Redis isolation)
//   4. reconnect : 300 VUs sudden reconnect / vote re-hydration storm
import { check, fail, sleep } from 'k6'
import http from 'k6/http'
import { Counter, Rate, Trend } from 'k6/metrics'

const BASE = (__ENV.TARGET_URL || 'http://127.0.0.1:3001').replace(/\/$/, '')
const SCENARIO = (__ENV.SCENARIO || 'all').toLowerCase()
const MAX_VUS = Number(__ENV.MAX_VUS || 500)

const joinLatency = new Trend('ep_join_duration_ms', true)
const voteStatusLatency = new Trend('ep_vote_status_duration_ms', true)
const configLatency = new Trend('ep_config_duration_ms', true)
const server5xxRate = new Rate('ep_5xx_rate')
const shedCount = new Counter('ep_load_shedded_total')

const ALL_SCENARIOS = {
  baseline: {
    executor: 'ramping-vus',
    exec: 'classroomBaseline',
    startVUs: 0,
    stages: [
      { duration: '10s', target: 30 },
      { duration: '20s', target: 30 },
      { duration: '5s', target: 0 },
    ],
  },
  megaroom: {
    executor: 'ramping-vus',
    exec: 'megaRoomBurst',
    startVUs: 0,
    startTime: SCENARIO === 'all' ? '45s' : '0s',
    stages: [
      { duration: '10s', target: Math.min(500, MAX_VUS) },
      { duration: '20s', target: Math.min(500, MAX_VUS) },
      { duration: '10s', target: 0 },
    ],
  },
  multiroom: {
    executor: 'ramping-vus',
    exec: 'multiRoomArena',
    startVUs: 0,
    startTime: SCENARIO === 'all' ? '95s' : '0s',
    stages: [
      { duration: '10s', target: Math.min(500, MAX_VUS) },
      { duration: '25s', target: Math.min(500, MAX_VUS) },
      { duration: '10s', target: 0 },
    ],
  },
  reconnect: {
    executor: 'ramping-vus',
    exec: 'reconnectStorm',
    startVUs: 0,
    startTime: SCENARIO === 'all' ? '150s' : '0s',
    stages: [
      { duration: '5s', target: Math.min(300, MAX_VUS) },
      { duration: '15s', target: Math.min(300, MAX_VUS) },
      { duration: '5s', target: 0 },
    ],
  },
}

const selectedScenarios =
  SCENARIO === 'all'
    ? ALL_SCENARIOS
    : ALL_SCENARIOS[SCENARIO]
      ? { [SCENARIO]: ALL_SCENARIOS[SCENARIO] }
      : { baseline: ALL_SCENARIOS.baseline }

export const options = {
  scenarios: selectedScenarios,
  thresholds: {
    http_req_duration: ['p(95)<500'],
    ep_5xx_rate: ['rate<0.01'],
  },
}

function trackResponse(res, trend) {
  if (trend) trend.add(res.timings.duration)
  server5xxRate.add(res.status >= 500 && res.status !== 503)
  if (res.status === 503 && String(res.body || '').includes('LOAD_SHEDDED')) {
    shedCount.add(1)
  }
}

export function setup() {
  const cfg = http.get(`${BASE}/api/config`)
  if (cfg.status !== 200) {
    fail(`ABORT: GET /api/config returned ${cfg.status}`)
  }
  const body = cfg.json()
  if (body?.modes?.llm !== 'mock' || body?.modes?.voice !== 'mock') {
    fail(`ABORT: target is NOT in mock mode (${JSON.stringify(body?.modes)}) — refusing to run k6`)
  }

  // Create a host session via Better Auth email sign-up for creating isolated test rooms
  const hostEmail = `k6-host-${Date.now()}@loadtest.invalid`
  const hostPass = `K6LoadTest!${Date.now()}`
  const signUp = http.post(
    `${BASE}/api/auth/sign-up/email`,
    JSON.stringify({ name: 'K6 Host', email: hostEmail, password: hostPass }),
    { headers: { 'Content-Type': 'application/json', Origin: BASE } },
  )

  const roomCodes = []
  if (signUp.status === 200 || signUp.status === 201) {
    const roomCount = SCENARIO === 'multiroom' || SCENARIO === 'all' ? 10 : 1
    for (let i = 0; i < roomCount; i++) {
      const created = http.post(
        `${BASE}/api/rooms`,
        JSON.stringify({ stageId: 'classroom-r301' }),
        { headers: { 'Content-Type': 'application/json', Origin: BASE } },
      )
      if (created.status === 201 || created.status === 200) {
        const code = created.json()?.roomCode
        if (code) roomCodes.push(code)
      }
    }
  }
  return { roomCodes, mockVerified: true }
}

export function classroomBaseline(data) {
  const cfg = http.get(`${BASE}/api/config`)
  trackResponse(cfg, configLatency)
  check(cfg, { 'config 200': (r) => r.status === 200 })

  const ready = http.get(`${BASE}/readyz`)
  trackResponse(ready, null)
  check(ready, { 'readyz 200': (r) => r.status === 200 })

  const code = data.roomCodes[0]
  if (code) {
    const joined = http.post(
      `${BASE}/api/rooms/${code}/join`,
      JSON.stringify({ displayName: `ClassVU${__VU}`, preferredRole: 'jury' }),
      { headers: { 'Content-Type': 'application/json', Origin: BASE } },
    )
    trackResponse(joined, joinLatency)
    check(joined, {
      'join handled (200/201/409/429)': (r) =>
        r.status === 200 || r.status === 201 || r.status === 409 || r.status === 429,
    })
    const token = joined.json()?.playerToken
    if (token) {
      const votes = http.get(`${BASE}/api/rooms/${code}/votes`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      trackResponse(votes, voteStatusLatency)
      check(votes, { 'votes status ok': (r) => r.status === 200 || r.status === 429 })
    }
  }
  sleep(0.5)
}

export function megaRoomBurst(data) {
  const code = data.roomCodes[0]
  const cfg = http.get(`${BASE}/api/config`)
  trackResponse(cfg, configLatency)
  if (code) {
    const joined = http.post(
      `${BASE}/api/rooms/${code}/join`,
      JSON.stringify({ displayName: `MegaVU${__VU}_${__ITER}`, preferredRole: 'jury' }),
      { headers: { 'Content-Type': 'application/json', Origin: BASE } },
    )
    trackResponse(joined, joinLatency)
    const token = joined.json()?.playerToken
    if (token) {
      const votes = http.get(`${BASE}/api/rooms/${code}/votes`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      trackResponse(votes, voteStatusLatency)
    }
  }
  sleep(0.25)
}

export function multiRoomArena(data) {
  const codes = data.roomCodes
  const code = codes.length > 0 ? codes[__VU % codes.length] : null
  const cfg = http.get(`${BASE}/api/config`)
  trackResponse(cfg, configLatency)
  if (code) {
    const joined = http.post(
      `${BASE}/api/rooms/${code}/join`,
      JSON.stringify({ displayName: `ArenaVU${__VU}`, preferredRole: 'jury' }),
      { headers: { 'Content-Type': 'application/json', Origin: BASE } },
    )
    trackResponse(joined, joinLatency)
  }
  sleep(0.3)
}

export function reconnectStorm(data) {
  const ready = http.get(`${BASE}/readyz`)
  trackResponse(ready, null)
  const cfg = http.get(`${BASE}/api/config`)
  trackResponse(cfg, configLatency)
  if (data.roomCodes[0]) {
    const state = http.get(`${BASE}/api/rooms/${data.roomCodes[0]}`)
    trackResponse(state, voteStatusLatency)
  }
  sleep(0.2)
}
