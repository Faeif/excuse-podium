const WORD_JOINER = '\u2060'
const LONE_CONSONANT = /^[\u0E01-\u0E2E]$/
const CANNOT_START = /^[\u0E30-\u0E3A\u0E47-\u0E4E]/
const CANNOT_END = /(?:[\u0E40-\u0E44]|[\u0E31\u0E37\u0E47][\u0E48-\u0E4B]?)$/
const CACHE_LIMIT = 2_000

const words =
  typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('th', { granularity: 'word' }) : null

// Bounded LRU cache so tab switches do not re-run Intl.Segmenter across 105+ catalog cards.
const memo = new Map<string, string>()

/** Browsers split Thai lines with a dictionary that lacks loanwords, so one word can wrap in the middle. */
export function keepThaiWords(text: string): string {
  if (!words || !/[\u0E01-\u0E2E]/.test(text)) return text
  const hit = memo.get(text)
  if (hit !== undefined) {
    memo.delete(text)
    memo.set(text, hit)
    return hit
  }
  let previous = ''
  let kept = ''
  for (const { segment } of words.segment(text)) {
    const isSplitWord =
      /[\u0E01-\u0E4E]$/.test(previous) &&
      /^[\u0E01-\u0E4E]/.test(segment) &&
      (LONE_CONSONANT.test(previous) ||
        LONE_CONSONANT.test(segment) ||
        CANNOT_START.test(segment) ||
        CANNOT_END.test(previous))
    kept += isSplitWord ? WORD_JOINER + segment : segment
    previous = segment
  }
  if (memo.size >= CACHE_LIMIT) {
    const oldest = memo.keys().next().value
    if (oldest !== undefined) memo.delete(oldest)
  }
  memo.set(text, kept)
  return kept
}
