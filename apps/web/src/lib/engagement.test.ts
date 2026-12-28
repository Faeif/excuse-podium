import { describe, expect, it } from 'vitest'
import {
  COLD_START_TURN_THRESHOLD,
  formatCompactCount,
  resolveEngagementBadge,
} from './engagement.ts'

describe('engagement counter psychology and formatting', () => {
  it('shows NEW badge below the cold-start threshold instead of tiny numbers', () => {
    expect(resolveEngagementBadge(0)).toEqual({ kind: 'new' })
    expect(resolveEngagementBadge(COLD_START_TURN_THRESHOLD - 1)).toEqual({ kind: 'new' })
    expect(resolveEngagementBadge(undefined)).toBeNull()
  })

  it('shows real exact counts from threshold up to 999 and compact k/m above 1000', () => {
    expect(resolveEngagementBadge(COLD_START_TURN_THRESHOLD)).toEqual({
      kind: 'count',
      count: 10,
      label: '10',
    })
    expect(resolveEngagementBadge(428)).toEqual({ kind: 'count', count: 428, label: '428' })
    expect(resolveEngagementBadge(1250)).toEqual({ kind: 'count', count: 1250, label: '1.3k' })
    expect(resolveEngagementBadge(34400)).toEqual({ kind: 'count', count: 34400, label: '34.4k' })
    expect(formatCompactCount(1_200_000)).toBe('1.2m')
  })
})
