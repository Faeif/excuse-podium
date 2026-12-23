const THAI_FALSE_POSITIVE_COMPOUNDS: Record<string, readonly string[]> = {
  เรา: ['หัวเราะ', 'เราะ'],
  มา: ['ประมาณ', 'สามารถ', 'มาตรา', 'มาตรฐาน'],
  ดี: ['ยินดี', 'คดี', 'พอดี', 'อดีต'],
}

export function matchesLiveWord(text: string, term: string): boolean {
  const normalizedText = text
    .normalize('NFC')
    .replace(/\u0e4d\u0e32/g, '\u0e33')
    .toLowerCase()
  const needle = term
    .normalize('NFC')
    .replace(/\u0e4d\u0e32/g, '\u0e33')
    .trim()
    .toLowerCase()
  if (!needle || !normalizedText) return false
  if (/^[\x20-\x7e]+$/.test(needle)) {
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i').test(normalizedText)
  }
  let masked = normalizedText
  for (const compound of THAI_FALSE_POSITIVE_COMPOUNDS[needle] ?? []) {
    masked = masked.replaceAll(compound, ' ')
  }
  return masked.includes(needle)
}
