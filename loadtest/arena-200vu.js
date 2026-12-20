// k6 200-VU smoke & readiness load test (Cat V/VI). Run only via `make loadtest` (enforces mock modes).
import { check, sleep } from 'k6'
import http from 'k6/http'

export const options = {
  stages: [
    { duration: '15s', target: 50 },
    { duration: '30s', target: 200 },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
  },
}

const BASE = (__ENV.TARGET_URL || 'http://127.0.0.1:3001').replace(/\/$/, '')

export default function () {
  const res = http.get(`${BASE}/api/config`)
  check(res, {
    'status is 200': (r) => r.status === 200,
    'modes are mock': (r) => {
      const body = r.json()
      return body?.modes?.llm === 'mock' && body?.modes?.voice === 'mock'
    },
  })
  sleep(0.5)
}
