import { describe, expect, it } from 'vitest'
import { loginPath, safeReturnPath } from './returnPath.ts'

const ORIGIN = 'https://podium.test'

describe('safeReturnPath', () => {
  it('brings a host back to the exact page they left', () => {
    const page = '/room/new/setup?stage=dorm-night#flow'
    const next = new URL(loginPath(page), ORIGIN).searchParams.get('next')
    expect(safeReturnPath(next, ORIGIN)).toBe(page)
  })

  it.each([
    null,
    '',
    'https://evil.test/a',
    '//evil.test',
    '/\\evil.test',
    '/.//evil.test',
    'javascript:alert(1)',
    'http://',
    '/login?next=/create',
  ])('sends %s to Episodes', (next) => {
    expect(safeReturnPath(next, ORIGIN)).toBe('/episodes')
  })
})
