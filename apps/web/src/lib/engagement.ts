/**
 * Minimum real interaction turns before displaying a numeric counter on story cards.
 * Below this threshold we display a "NEW" badge to avoid the empty-restaurant effect
 * without ever fabricating fake counts.
 */
export const COLD_START_TURN_THRESHOLD = 10

export type EngagementBadge = { kind: 'new' } | { kind: 'count'; count: number; label: string }

const COMPACT_EN = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
})

/**
 * Formats counts into compact, card-safe labels (e.g. 42, 1.2k, 34.4k, 1.2m)
 * that stay narrow across Thai, English, Chinese, and Japanese UI layouts.
 */
export function formatCompactCount(count: number): string {
  const safe = Math.max(0, Math.floor(count))
  if (safe < 1000) return String(safe)
  return COMPACT_EN.format(safe).toLowerCase()
}

export function resolveEngagementBadge(turns: number | undefined): EngagementBadge | null {
  if (turns === undefined || !Number.isFinite(turns)) return null
  const safe = Math.max(0, Math.floor(turns))
  if (safe < COLD_START_TURN_THRESHOLD) return { kind: 'new' }
  return { kind: 'count', count: safe, label: formatCompactCount(safe) }
}
