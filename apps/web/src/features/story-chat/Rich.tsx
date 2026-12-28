import type { ReactNode } from 'react'

const BULLET = /^\s*[-*•]\s+/
const NUMBER = /^\s*\d+[.)]\s+/
const HEADING = /^\s*#{1,6}\s+/

/** Bold and slanted words. Anything else stays as it was written. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`)/).map((part, i) => {
    const key = `${i}-${part}`
    if (/^\*\*.+\*\*$/.test(part)) return <strong key={key}>{part.slice(2, -2)}</strong>
    if (/^\*.+\*$/.test(part)) return <em key={key}>{part.slice(1, -1)}</em>
    return /^`.+`$/.test(part) ? part.slice(1, -1) : part
  })
}

interface Block {
  kind: 'heading' | 'bullets' | 'numbers' | 'words'
  lines: string[]
}

export function blocksOf(text: string): Block[] {
  const blocks: Block[] = []
  let isApart = true
  for (const line of text.split('\n')) {
    if (!line.trim()) {
      isApart = true
      continue
    }
    const [kind, mark] = HEADING.test(line)
      ? (['heading', HEADING] as const)
      : BULLET.test(line)
        ? (['bullets', BULLET] as const)
        : NUMBER.test(line)
          ? (['numbers', NUMBER] as const)
          : (['words', /^/] as const)
    const last = blocks.at(-1)
    const words = line.replace(mark, '')
    const isList = kind === 'bullets' || kind === 'numbers'
    if (last?.kind === kind && (isList || (kind === 'words' && !isApart))) last.lines.push(words)
    else blocks.push({ kind, lines: [words] })
    isApart = false
  }
  return blocks
}

/** What the AI says, with the little formatting it uses. It is only ever shown as text. */
export function Rich({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-2 break-words text-body leading-relaxed">
      {blocksOf(text).map(({ kind, lines }, i) => {
        const key = `${i}-${kind}`
        if (kind === 'heading')
          return (
            <h3 key={key} className="font-display text-label font-bold">
              {inline(lines.join(' '))}
            </h3>
          )
        if (kind === 'words')
          return (
            <p key={key} className="whitespace-pre-wrap">
              {inline(lines.join('\n'))}
            </p>
          )
        const List = kind === 'bullets' ? 'ul' : 'ol'
        return (
          <List
            key={key}
            className={`flex flex-col gap-1 pl-5 marker:text-marquee ${kind === 'bullets' ? 'list-disc' : 'list-decimal'}`}
          >
            {lines.map((line) => (
              <li key={line}>{inline(line)}</li>
            ))}
          </List>
        )
      })}
    </div>
  )
}
