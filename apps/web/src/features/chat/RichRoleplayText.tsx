import { assetUrl, hasAsset } from '@ep/assets'
import { Fragment } from 'react'
import { keepThaiWords } from '../../lib/thaiWrap.ts'

const GIFT_RE = /^\[GIFT:([a-z0-9._-]+)\|([^\]]+)\]\s*([\s\S]*)$/i

/** Renders inline `*action*` fragments cleanly even inside spoken quotes. */
function renderInlineAsterisks(text: string, italicClass: string) {
  const parts = text.split(/(\*[^*]+\*)/g).filter(Boolean)
  let offset = 0
  return parts.map((part) => {
    const key = `${offset}:${part.slice(0, 12)}`
    offset += part.length
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={key} className={italicClass}>
          {keepThaiWords(part.slice(1, -1))}
        </em>
      )
    }
    return <Fragment key={key}>{keepThaiWords(part)}</Fragment>
  })
}

/**
 * Pure React Khui-AI × Hiyam Roleplay Typography Renderer (Zero HTML injection / Zero XSS):
 * - Renders `[GIFT:assetId|title]` as a Hiyam-style Photo Gift Card inside the chat stream.
 * - Renders `[Location | Day | Time]` headers as crisp translucent scene chips.
 * - Renders `*action / sensory narration*` as soft italic prose (including inline inside `"quotes"`).
 * - Renders `"spoken dialogue"` as crisp bright foreground speech.
 */
export function RichRoleplayText({
  text,
  tone = 'character',
  giftSentLabel = 'YOU SENT',
}: {
  text: string
  tone?: 'character' | 'player'
  giftSentLabel?: string
}) {
  const giftMatch = GIFT_RE.exec(text.trim())
  if (giftMatch) {
    const assetId = giftMatch[1] ?? ''
    const title = (giftMatch[2] ?? '').trim()
    const rest = (giftMatch[3] ?? '').trim()
    return (
      <div className="flex flex-col gap-2">
        <div className="w-56 overflow-hidden rounded-card border border-cream/20 bg-ink text-cream shadow-float sm:w-64">
          {hasAsset(assetId) && (
            <div className="flex h-36 w-full items-center justify-center bg-gradient-to-b from-marquee/20 via-ink-soft to-ink p-3">
              <img
                src={assetUrl(assetId, 384)}
                alt={title}
                className="max-h-full max-w-full object-contain drop-shadow-md"
              />
            </div>
          )}
          <div className="flex flex-col gap-0.5 px-3.5 py-2.5">
            <span className="font-mono text-micro font-bold tracking-wider text-marquee uppercase">
              {giftSentLabel}
            </span>
            <strong className="font-display text-lead font-bold text-cream">
              {keepThaiWords(title)}
            </strong>
          </div>
        </div>
        {rest && (
          <p className="text-small whitespace-pre-wrap">
            {renderInlineAsterisks(
              rest,
              tone === 'player' ? 'text-ink/75 italic' : 'text-cream/65 italic',
            )}
          </p>
        )}
      </div>
    )
  }

  const lines = text
    .split('\n')
    .map((raw) => raw.trim())
    .filter(Boolean)
    .reduce<Array<{ key: string; value: string }>>((acc, value) => {
      const seen = acc.filter((item) => item.value === value).length
      acc.push({ key: `${seen}:${value.slice(0, 24)}`, value })
      return acc
    }, [])

  const italicClass = tone === 'player' ? 'text-ink/75 italic' : 'text-cream/65 italic'
  const quoteClass = tone === 'player' ? 'font-semibold text-ink' : 'font-medium text-cream'

  return (
    <div className="flex flex-col gap-1.5 text-body leading-relaxed">
      {lines.map(({ key, value }) => {
        if (value.startsWith('[') && value.endsWith(']') && value.length <= 120) {
          return (
            <span
              key={`hdr:${key}`}
              className="inline-flex self-start rounded-pill border border-cream/15 bg-ink/70 px-2.5 py-0.5 text-micro font-medium text-marquee"
            >
              {keepThaiWords(value.slice(1, -1))}
            </span>
          )
        }
        const tokens = value
          .split(/("[^"]+"|“[^”]+”|\*[^*]+\*)/g)
          .filter(Boolean)
          .reduce<Array<{ key: string; tok: string }>>((acc, tok) => {
            const count = acc.filter((x) => x.tok === tok).length
            acc.push({ key: `${count}:${tok.slice(0, 16)}`, tok })
            return acc
          }, [])

        return (
          <p key={`ln:${key}`} className="whitespace-pre-wrap">
            {tokens.map(({ key: tokKey, tok }) => {
              if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
                return (
                  <em key={tokKey} className={italicClass}>
                    {keepThaiWords(tok.slice(1, -1))}
                  </em>
                )
              }
              if (
                (tok.startsWith('"') && tok.endsWith('"')) ||
                (tok.startsWith('“') && tok.endsWith('”'))
              ) {
                return (
                  <span key={tokKey} className={quoteClass}>
                    {renderInlineAsterisks(tok, italicClass)}
                  </span>
                )
              }
              return <Fragment key={tokKey}>{keepThaiWords(tok)}</Fragment>
            })}
          </p>
        )
      })}
    </div>
  )
}
