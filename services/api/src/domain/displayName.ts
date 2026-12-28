import { deduplicateDisplayName, RawDisplayNameInput, sanitizeDisplayName } from '@ep/contracts'

const URL_PATTERN = /(?:https?:\/\/|www\.|\.[a-z]{2,}\/)/i

// Basic PG filter for classroom R301 projector safety (normalized lowercase checks)
const BLOCKED_TERMS = [
  'fuck',
  'shit',
  'bitch',
  'cunt',
  'nigger',
  'faggot',
  'whore',
  'slut',
  'porn',
  'เหี้ย',
  'สัตว์นรก',
  'ควย',
  'หี',
  'เย็ด',
  'แม่งเอ๊ย',
  'ระยำ',
]

export function containsBlockedDisplayName(name: string): boolean {
  const normalized = sanitizeDisplayName(name).toLowerCase()
  if (URL_PATTERN.test(normalized)) return true
  const compact = normalized.replace(/[\s._-]+/g, '')
  return BLOCKED_TERMS.some((term) => normalized.includes(term) || compact.includes(term))
}

export type PrepareDisplayNameResult =
  { ok: true; displayName: string } | { ok: false; code: 'BAD_REQUEST' }

export function prepareDisplayName(
  raw: string,
  existingNames: Iterable<string>,
): PrepareDisplayNameResult {
  const parsed = RawDisplayNameInput.safeParse(raw)
  if (!parsed.success) return { ok: false, code: 'BAD_REQUEST' }
  if (containsBlockedDisplayName(parsed.data)) return { ok: false, code: 'BAD_REQUEST' }
  try {
    const displayName = deduplicateDisplayName(parsed.data, existingNames)
    return { ok: true, displayName }
  } catch {
    return { ok: false, code: 'BAD_REQUEST' }
  }
}

export { deduplicateDisplayName, sanitizeDisplayName }
