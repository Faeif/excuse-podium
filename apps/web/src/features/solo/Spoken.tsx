import { partsOf } from '@ep/contracts'
import { type LineLook, Script } from './Script.tsx'

/** What somebody says in quotes, and what they do meanwhile apart from it. */
export function Spoken({
  text,
  shown = text.length,
  look,
  isInline = false,
}: {
  text: string
  shown?: number
  look?: LineLook | undefined
  isInline?: boolean
}) {
  return partsOf(text).map(({ kind, text: part, at }) => {
    const isAct = kind === 'done'
    // Brackets are written but not shown.
    const seen = shown - at - (isAct ? 1 : 0)
    if (isInline) {
      const isLast = at + part.length >= text.length
      return isAct ? (
        <em key={at} className="font-body font-normal text-small opacity-70">
          {part}{' '}
        </em>
      ) : (
        <span key={at}>
          “<Script text={part.trim()} shown={part.length} look={look} />”{!isLast && ' '}
        </span>
      )
    }
    if (isAct) {
      return (
        <p key={at} data-act className="text-small text-ink/70 italic md:text-body">
          <Script text={part} shown={seen} />
        </p>
      )
    }
    const words = part.trim()
    const start = part.length - part.trimStart().length
    return (
      <p key={at} className="font-display text-lead font-bold md:text-title">
        <span className={seen > start ? '' : 'opacity-0'}>“</span>
        <Script text={words} shown={seen - start} look={look} />
        <span className={seen - start < words.length ? 'opacity-0' : ''}>”</span>
      </p>
    )
  })
}
