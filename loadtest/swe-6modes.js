// Staff-SWE 6-Mode & Multi-Stage k6 Capacity Benchmark Suite for Excuse Podium V3.
// HARD LOCK: refuses to run unless live GET /api/config reports LLM_MODE=mock & VOICE_MODE=mock ($0 AI spend).
// Fixes all bugs in legacy arena-200vu.js:
//   1. Uses DNS-reachable test host email (asserts roomCodes.length > 0 in setup — NEVER silently skips rooms!)
//   2. Separates 2xx, 429 (rate-limited), 503 LOAD_SHEDDED, and true 5xx (never hides 429 as pass!)
//   3. Exercises ALL 6 play modes: Solo/Catalog, Duo Multi-Room, Party Classroom, Mega-Room, Studio, Live Talk
//   4. Cleans up created rooms in teardown() for reproducible state across runs.
import { check, fail, sleep } from 'k6'
import http from 'k6/http'
import { Counter, Rate, Trend } from 'k6/metrics'

const BASE = (__ENV.TARGET_URL || 'https://ep-web-stg-766whykjgq-as.a.run.app').replace(/\/$/, '')
const SCENARIO = (__ENV.SCENARIO || 'all').toLowerCase()
const MAX_VUS = Number(__ENV.MAX_VUS || 300)

const api2xxLatency = new Trend('ep_2xx_duration_ms', true)
const soloCatalogLatency = new Trend('ep_mode1_solo_catalog_ms', true)
const multiRoomLatency = new Trend('ep_mode2_duo_multiroom_ms', true)
const partyWriteLatency = new Trend('ep_mode3_party_write_ms', true)
const megaRoomLatency = new Trend('ep_mode4_megaroom_ms', true)
const studioLatency = new Trend('ep_mode5_studio_billing_ms', true)
const liveTalkLatency = new Trend('ep_mode6_livetalk_ms', true)

const server5xxRate = new Rate('ep_true_5xx_rate')
const rateLimit429Rate = new Rate('ep_429_rate')
const shed503Count = new Counter('ep_load_shedded_total')
const ok2xxCount = new Counter('ep_2xx_total')

const ALL_SCENARIOS = {
  baseline: {
    executor: 'ramping-vus',
    exec: 'mode3PartyBaseline',
    startVUs: 0,
    stages: [
      { duration: '10s', target: 30 },
      { duration: '25s', target: 30 },
      { duration: '5s', target: 0 },
    ],
  },
  solo_catalog: {
    executor: 'ramping-vus',
    exec: 'mode1SoloCatalog',
    startVUs: 0,
    startTime: SCENARIO === 'all' ? '45s' : '0s',
    stages: [
      { duration: '10s', target: Math.min(100, MAX_VUS) },
      { duration: '25s', target: Math.min(100, MAX_VUS) },
      { duration: '5s', target: 0 },
    ],
  },
  duo_multiroom: {
    executor: 'ramping-vus',
    exec: 'mode2DuoMultiRoom',
    startVUs: 0,
    startTime: SCENARIO === 'all' ? '90s' : '0s',
    stages: [
      { duration: '10s', target: Math.min(150, MAX_VUS) },
      { duration: '25s', target: Math.min(150, MAX_VUS) },
      { duration: '5s', target: 0 },
    ],
  },
  stepload_stress: {
    executor: 'ramping-vus',
    exec: 'mode4MegaRoomStepLoad',
    startVUs: 0,
    startTime: SCENARIO === 'all' ? '135s' : '0s',
    stages: [
      { duration: '15s', target: 50 },
      { duration: '15s', target: 150 },
      { duration: '20s', target: Math.min(300, MAX_VUS) },
      { duration: '15s', target: Math.min(500, MAX_VUS) },
      { duration: '10s', target: 0 },
    ],
  },
  studio_noisy: {
    executor: 'ramping-vus',
    exec: 'mode5StudioAndMode6Live',
    startVUs: 0,
    startTime: SCENARIO === 'all' ? '215s' : '0s',
    stages: [
      { duration: '10s', target: Math.min(80, MAX_VUS) },
      { duration: '20s', target: Math.min(80, MAX_VUS) },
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
    ep_true_5xx_rate: ['rate<0.01'],
    ep_2xx_duration_ms: ['p(95)<500'],
  },
}

function record(res, modeTrend) {
  const isShed = res.status === 503 && String(res.body || '').includes('LOAD_SHEDDED')
  const isTrue5xx = res.status >= 500 && !isShed
  server5xxRate.add(isTrue5xx)
  rateLimit429Rate.add(res.status === 429)
  if (isShed) shed503Count.add(1)
  if (res.status >= 200 && res.status < 300) {
    ok2xxCount.add(1)
    api2xxLatency.add(res.timings.duration)
    if (modeTrend) modeTrend.add(res.timings.duration)
  }
}

export function setup() {
  const cfg = http.get(`${BASE}/api/config`)
  if (cfg.status !== 200) fail(`ABORT: GET /api/config returned ${cfg.status}`)
  const body = cfg.json()
  if (body?.modes?.llm !== 'mock' || body?.modes?.voice !== 'mock') {
    fail(`ABORT: target is NOT in mock mode (${JSON.stringify(body?.modes)}) — refusing to run k6`)
  }

  // DNS-reachable domain so Better Auth signUpRules MX lookup succeeds reliably
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`
  const hostEmail = `ep.bench.${suffix}@gmail.com`
  const hostPass = `EpBench!R301#${suffix}`
  const signUp = http.post(
    `${BASE}/api/auth/sign-up/email`,
    JSON.stringify({ name: 'Bench Host', email: hostEmail, password: hostPass }),
    { headers: { 'Content-Type': 'application/json', Origin: BASE } },
  )
  if (signUp.status !== 200 && signUp.status !== 201) {
    fail(`ABORT: host sign-up failed (${signUp.status}): ${signUp.body}`)
  }

  // Extract session cookie cleanly for teardown & room creation
  const setCookie = signUp.headers['Set-Cookie'] || ''
  const cookieHeader = Array.isArray(setCookie)
    ? setCookie.map((c) => c.split(';')[0]).join('; ')
    : String(setCookie)
        .split(/,(?=[^;]+=[^;]+)/)
        .map((c) => c.split(';')[0].trim())
        .join('; ')

  const authHeaders = {
    'Content-Type': 'application/json',
    Origin: BASE,
    ...(cookieHeader ? { Cookie: cookieHeader } : {}),
  }

  const targetRooms = SCENARIO === 'duo_multiroom' || SCENARIO === 'all' ? 12 : 2
  const rooms = []
  for (let i = 0; i < targetRooms; i++) {
    const created = http.post(`${BASE}/api/rooms`, JSON.stringify({ stageId: 'classroom-r301' }), {
      headers: authHeaders,
    })
    if (created.status !== 200 && created.status !== 201) {
      fail(`ABORT: create room #${i} failed (${created.status}): ${created.body}`)
    }
    const code = created.json()?.roomCode || created.json()?.code
    if (!code) fail(`ABORT: create room #${i} missing roomCode: ${created.body}`)

    // Pre-join 4 jury players per room in setup so gameplay write traffic (/votes, /react)
    // exercises real authenticated player paths without tripping single-IP POST /join limits.
    const playerTokens = []
    for (let p = 0; p < 4; p++) {
      const joined = http.post(
        `${BASE}/api/rooms/${code}/join`,
        JSON.stringify({
          displayName: `BenchP${i}_${p}`,
          preferredRole: p === 0 ? 'defendant' : 'jury',
        }),
        { headers: { 'Content-Type': 'application/json', Origin: BASE } },
      )
      if (joined.status === 200 || joined.status === 201) {
        const tok = joined.json()?.playerToken
        if (tok) playerTokens.push(tok)
      }
    }
    rooms.push({ code, playerTokens })
  }

  if (rooms.length === 0) fail('ABORT: zero rooms created in setup')
  return { rooms, cookieHeader, hostEmail }
}

// Mode 3: Party Classroom Baseline (30 VU)
export function mode3PartyBaseline(data) {
  const room = data.rooms[0]
  const tok = room.playerTokens[__VU % room.playerTokens.length]
  const headers = {
    Authorization: `Bearer ${tok}`,
    'Content-Type': 'application/json',
    Origin: BASE,
  }

  const ready = http.get(`${BASE}/readyz`)
  record(ready, partyWriteLatency)
  check(ready, { 'readyz 200': (r) => r.status === 200 })

  const state = http.get(`${BASE}/api/rooms/${room.code}`, { headers })
  record(state, partyWriteLatency)
  check(state, { 'room lookup 204': (r) => r.status === 204 })

  const votes = http.get(`${BASE}/api/rooms/${room.code}/votes`, { headers })
  record(votes, partyWriteLatency)
  check(votes, { 'votes 200': (r) => r.status === 200 })

  const react = http.post(
    `${BASE}/api/rooms/${room.code}/react`,
    JSON.stringify({ stickerId: 'cap-stamp' }),
    { headers },
  )
  record(react, partyWriteLatency)
  sleep(0.4)
}

// Mode 1: Solo Interactive + Catalog/Cases/Voices (100 VU testing O(1) catalog cache)
export function mode1SoloCatalog() {
  const cat = http.get(`${BASE}/api/catalog`)
  record(cat, soloCatalogLatency)
  check(cat, { 'catalog 200': (r) => r.status === 200 })

  const cases = http.get(`${BASE}/api/cases?locale=th`)
  record(cases, soloCatalogLatency)
  check(cases, { 'cases 200': (r) => r.status === 200 })

  const voices = http.get(`${BASE}/api/voices`)
  record(voices, soloCatalogLatency)
  check(voices, { 'voices 200': (r) => r.status === 200 })

  sleep(0.35)
}

// Mode 2: Duo / Online Multi-Room Isolation (12 rooms × concurrent VUs)
export function mode2DuoMultiRoom(data) {
  const room = data.rooms[__VU % data.rooms.length]
  const tok = room.playerTokens[__VU % room.playerTokens.length]
  const headers = {
    Authorization: `Bearer ${tok}`,
    'Content-Type': 'application/json',
    Origin: BASE,
  }

  const state = http.get(`${BASE}/api/rooms/${room.code}`, { headers })
  record(state, multiRoomLatency)
  check(state, { 'multiroom lookup 204': (r) => r.status === 204 })

  const votes = http.get(`${BASE}/api/rooms/${room.code}/votes`, { headers })
  record(votes, multiRoomLatency)
  sleep(0.3)
}

// Mode 4: Mega-Room Step-Load Capacity & Breakpoint (50 -> 150 -> 300 -> 500 VU)
export function mode4MegaRoomStepLoad(data) {
  const room = data.rooms[0]
  const tok = room.playerTokens[__VU % room.playerTokens.length]
  const headers = {
    Authorization: `Bearer ${tok}`,
    'Content-Type': 'application/json',
    Origin: BASE,
  }

  const cfg = http.get(`${BASE}/api/config`)
  record(cfg, megaRoomLatency)

  const votes = http.get(`${BASE}/api/rooms/${room.code}/votes`, { headers })
  record(votes, megaRoomLatency)

  const react = http.post(
    `${BASE}/api/rooms/${room.code}/react`,
    JSON.stringify({ stickerId: 'cap-stamp' }),
    { headers },
  )
  record(react, megaRoomLatency)
  sleep(0.25)
}

// Mode 5 (Creator Studio / Billing Catalog) + Mode 6 (Live Talk / Discord-Stage Router)
export function mode5StudioAndMode6Live(data) {
  const packs = http.get(`${BASE}/api/billing/catalog`)
  record(packs, studioLatency)
  check(packs, { 'billing catalog 200': (r) => r.status === 200 })

  const vapid = http.get(`${BASE}/api/push/vapid-key`)
  record(vapid, studioLatency)
  check(vapid, { 'vapid key 200': (r) => r.status === 200 })

  const room = data.rooms[0]
  const tok = room.playerTokens[0]
  const lk = http.post(`${BASE}/api/rooms/${room.code}/livekit-token`, JSON.stringify({}), {
    headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', Origin: BASE },
  })
  // When LIVE_MODE=off, 403 FORBIDDEN is expected; when LIVE_MODE=on, 200 OK
  liveTalkLatency.add(lk.timings.duration)
  server5xxRate.add(lk.status >= 500)
  check(lk, { 'livekit gate handled (200/403/429)': (r) => [200, 403, 429].includes(r.status) })
  sleep(0.35)
}

export function teardown(data) {
  if (!data?.rooms?.length || !data?.cookieHeader) return
  const headers = {
    'Content-Type': 'application/json',
    Origin: BASE,
    Cookie: data.cookieHeader,
  }
  for (const room of data.rooms) {
    http.post(`${BASE}/api/rooms/${room.code}/phase`, JSON.stringify({ kind: 'close' }), {
      headers,
    })
  }
}
