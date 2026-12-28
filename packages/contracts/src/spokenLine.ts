/** A line is what somebody says, with what they do meanwhile in brackets: "(whispers) Come here." */
export interface LinePart {
  kind: 'said' | 'done'
  text: string
  /** Where it starts in the line, brackets included. */
  at: number
}

const DONE = /\(([^()]*)\)|\*([^*]*)\*/g

export function partsOf(line: string): LinePart[] {
  const parts: LinePart[] = []
  let at = 0
  const say = (until: number) => {
    if (line.slice(at, until).trim()) parts.push({ kind: 'said', text: line.slice(at, until), at })
  }
  for (const match of line.matchAll(DONE)) {
    say(match.index)
    const text = (match[1] ?? match[2] ?? '').trim()
    if (text) parts.push({ kind: 'done', text, at: match.index })
    at = match.index + match[0].length
  }
  say(line.length)
  return parts
}

/** Only what is said out loud. */
export const wordsOf = (line: string): string =>
  partsOf(line)
    .filter(({ kind }) => kind === 'said')
    .map(({ text }) => text.trim())
    .join(' ')

const QUOTED = /[“"]([^”"]{4,})[”"]/
const SHORTEST_NAME = 3

/**
 * Narration that a character would read out about themselves ("Yoko cuts in: ..."), turned into
 * their words with the narration in brackets. Nothing when the line does not speak of them by name.
 */
export function unquote(line: string, name: string): string | null {
  const [all, words] = QUOTED.exec(line) ?? []
  if (!all || !words) return null
  const start = line.indexOf(all)
  const around = [line.slice(0, start), line.slice(start + all.length)]
  const called = name.split(/\s+/).filter((part) => part.length >= SHORTEST_NAME && part !== 'The')
  // People do speak of themselves by name, but a sentence that opens with it tells what they do.
  const opens = (text: string) => called.some((part) => text.trimStart().startsWith(part))
  if (!around.some(opens)) return null
  const [before, after] = around.map((text) => {
    const told = text.replace(/[()*]/g, '').trim()
    return told ? `(${told})` : ''
  })
  return [before, words, after].filter(Boolean).join(' ')
}
