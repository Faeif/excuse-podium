import { Fragment } from 'react'
import { keepThaiWords } from '../../lib/thaiWrap.ts'

/**
 * Pure React Khui-AI-grade Roleplay Typography Renderer (Zero HTML injection / Zero XSS):
 * - Renders `[Location | Day | Time]` headers as crisp translucent scene chips.
 * - Renders `*action / sensory narration*` as soft dimmed italic prose.
 * - Renders `"spoken dialogue"` as crisp bright foreground speech.
 */
export function RichRoleplayText({ text }: { text: string }) {
  const lines = text
    .split('\n')
    .map((raw) => raw.trim())
    .filter(Boolean)
    .reduce<Array<{ key: string; value: string }>>((acc, value) => {
      const seen = acc.filter((item) => item.value === value).length
      acc.push({ key: `${seen}:${value.slice(0, 24)}`, value })
      return acc
    }, [])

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
          .split(/(\*[^*]+\*|"[^"]+"|“[^”]+”)/g)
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
                  <em key={tokKey} className="text-cream/65 italic">
                    {keepThaiWords(tok.slice(1, -1))}
                  </em>
                )
              }
              if (
                (tok.startsWith('"') && tok.endsWith('"')) ||
                (tok.startsWith('“') && tok.endsWith('”'))
              ) {
                return (
                  <span key={tokKey} className="font-medium text-cream">
                    {keepThaiWords(tok)}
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
