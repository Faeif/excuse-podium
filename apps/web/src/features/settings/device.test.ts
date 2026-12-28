import { expect, test } from 'vitest'
import { deviceKind } from './device.ts'

test.each([
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 'iphone'],
  ['Mozilla/5.0 (Linux; Android 15; Pixel 9)', 'android'],
  ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'mac'],
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'windows'],
  ['curl/8', 'other'],
  [null, 'other'],
])('%s is told apart', (userAgent, kind) => {
  expect(deviceKind(userAgent)).toBe(kind)
})
