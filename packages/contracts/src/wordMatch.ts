const THAI_FALSE_POSITIVE_COMPOUNDS: Record<string, readonly string[]> = {
  เรา: ['หัวเราะ', 'เราะ'],
  มา: ['ประมาณ', 'สามารถ', 'มาตรา', 'มาตรฐาน'],
  ดี: ['ยินดี', 'คดี', 'พอดี', 'อดีต'],
  รัก: ['น่ารัก', 'ที่รัก', 'รักษา'],
  ชอบ: ['รับผิดชอบ'],
  ผิด: ['รับผิดชอบ'],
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

const thaiWords = new Intl.Segmenter('th', { granularity: 'word' })

/** Stricter, for words that cost the player: "งก" must not be found inside "ทั้งกลุ่ม". */
export function saysWholeWord(text: string, term: string): boolean {
  if (!matchesLiveWord(text, term)) return false
  const said = text.normalize('NFC').toLowerCase()
  const word = term.normalize('NFC').trim().toLowerCase()
  const edges = new Set([said.length, ...[...thaiWords.segment(said)].map(({ index }) => index)])
  for (let at = said.indexOf(word); at >= 0; at = said.indexOf(word, at + 1)) {
    if (edges.has(at) && edges.has(at + word.length)) return true
  }
  return false
}
