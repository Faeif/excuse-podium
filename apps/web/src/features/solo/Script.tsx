export type LineLook = 'pop' | 'wave' | 'tremble' | 'whisper'

const LOOKS: Record<LineLook, string> = {
  pop: 'motion-safe:animate-pop-in',
  wave: 'motion-safe:animate-wave',
  tremble: 'motion-safe:animate-tremble',
  whisper: 'italic opacity-80',
}

export const isLook = (id: string): id is LineLook => id in LOOKS

const words = new Intl.Segmenter('th', { granularity: 'word' })
/** What belongs to the word before it: a joiner for words split wrongly, and closing marks. */
const HANGS_ON = /^[\u2060!?.,…:;)\]”"']/

/** Words that move one by one must not come apart at the end of a line. */
export function wordsOf(text: string): string[] {
  const kept: string[] = []
  for (const { segment } of words.segment(text)) {
    if (kept.length > 0 && (HANGS_ON.test(segment) || kept.at(-1)?.endsWith('\u2060')))
      kept.push((kept.pop() ?? '') + segment)
    else kept.push(segment)
  }
  return kept
}

/** Stories mark stage directions with asterisks. The rest of the line holds its place unseen. */
export function Script({
  text,
  shown,
  look,
}: {
  text: string
  shown: number
  look?: LineLook | undefined
}) {
  let start = 0
  return text.split('*').map((part, index) => {
    const from = start
    start += part.length + 1
    const Tag = index % 2 ? 'em' : 'span'
    return (
      <Tag key={from}>
        {look ? (
          <Moving text={part} shown={shown - from} look={look} />
        ) : (
          <>
            {part.slice(0, Math.max(0, shown - from))}
            <span className="opacity-0">{part.slice(Math.max(0, shown - from))}</span>
          </>
        )}
      </Tag>
    )
  })
}

function Moving({ text, shown, look }: { text: string; shown: number; look: LineLook }) {
  let start = 0
  return wordsOf(text).map((word, index) => {
    const from = start
    start += word.length
    return (
      <span
        key={from}
        style={{ animationDelay: look === 'wave' ? `${index * 90}ms` : undefined }}
        className={`inline-block whitespace-pre ${shown > from ? LOOKS[look] : 'opacity-0'}`}
      >
        {word}
      </span>
    )
  })
}
