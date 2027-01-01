import { parseDirectedSceneScript, type StoryMediaAsset } from '@ep/contracts'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconCheck } from '../../ui/StudioIcons.tsx'

interface AtSuggestion {
  id: string
  group: 'protagonist' | 'cast' | 'media'
  label: string
  insert: string
  ownLine?: boolean | undefined
}

/**
 * Frontia-Grade Directed-Scene Script Editor (`1 line = 1 VN Frame`):
 * - Synchronized line numbers & live `Frame N · chars / 10,000` counter + 1-click Copy.
 * - Real `@` autocomplete menu (`{user}`, Cast + Emotion tags, `{bg::...}`, `{media::...}`).
 * - Live syntax validator flagging inline token text, unknown tags, and unknown asset names.
 * - Cursor-linked `onCursorFrameChange` callback so the right-hand Preview jumps to the exact
 *   frame the creator is currently editing in 0ms.
 */
export function DirectedSceneEditor({
  value,
  cast,
  mediaAssets,
  label,
  placeholder,
  maxLength = 10_000,
  onChange,
  onCursorFrameChange,
}: {
  value: string
  cast: ReadonlyArray<{ id: string; name: string }>
  mediaAssets?: readonly StoryMediaAsset[] | undefined
  label?: string | undefined
  placeholder?: string | undefined
  maxLength?: number | undefined
  onChange: (nextScript: string) => void
  onCursorFrameChange?: ((frameIndex: number) => void) | undefined
}) {
  const { t } = useTranslation('studio')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [atQuery, setAtQuery] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const parsed = useMemo(
    () =>
      parseDirectedSceneScript(value, {
        cast,
        mediaAssets,
      }),
    [value, cast, mediaAssets],
  )

  const lineCount = Math.max(4, value.split('\n').length)

  const suggestions = useMemo<AtSuggestion[]>(() => {
    const list: AtSuggestion[] = [
      { id: 'u-tag', group: 'protagonist', label: t('v6.atUserTag'), insert: '{user}' },
      { id: 'u-say', group: 'protagonist', label: t('v6.atUserSpeech'), insert: '{user}::""' },
    ]
    const emoHappy = t('v4.media.emo_happy', { defaultValue: 'happy' })
    const emoShocked = t('v4.media.emo_shocked', { defaultValue: 'shocked' })
    const emoBlush = t('v4.media.emo_blush', { defaultValue: 'blush' })
    for (const c of cast) {
      list.push({
        id: `c-${c.id}`,
        group: 'cast',
        label: `${c.name}::"..."`,
        insert: `${c.name}::""`,
      })
      for (const m of [emoHappy, emoShocked, emoBlush]) {
        list.push({
          id: `c-${c.id}-${m}`,
          group: 'cast',
          label: `${c.name}_${m}`,
          insert: `${c.name}_${m}::""`,
        })
      }
    }
    for (const m of mediaAssets ?? []) {
      const prefix = m.bucket === 'backdrop' ? 'bg' : 'media'
      list.push({
        id: `m-${m.id}`,
        group: 'media',
        label: `{${prefix}::${m.name}}`,
        insert: `{${prefix}::${m.name}}`,
        ownLine: true,
      })
    }
    return list
  }, [cast, mediaAssets, t])

  const filtered = useMemo(() => {
    if (atQuery === null) return []
    const q = atQuery.trim().toLowerCase()
    if (!q) return suggestions.slice(0, 12)
    return suggestions.filter((s) => s.label.toLowerCase().includes(q)).slice(0, 12)
  }, [atQuery, suggestions])

  const notifyCursorFrame = (text: string, selectionStart: number) => {
    if (!onCursorFrameChange) return
    const lineIdx = text.slice(0, selectionStart).split('\n').length - 1
    const frameIdx = parsed.lineToFrame[lineIdx] ?? Math.max(0, parsed.frameCount - 1)
    onCursorFrameChange(frameIdx)
  }

  const handleTextChange = (next: string, cursorPos: number) => {
    onChange(next)
    const beforeCursor = next.slice(0, cursorPos)
    const atMatch = /@([^\s\n@]{0,24})$/.exec(beforeCursor)
    setAtQuery(atMatch ? (atMatch[1] ?? '') : null)
    const freshParsed = parseDirectedSceneScript(next, {
      cast,
      mediaAssets,
    })
    if (onCursorFrameChange) {
      const lineIdx = beforeCursor.split('\n').length - 1
      onCursorFrameChange(
        freshParsed.lineToFrame[lineIdx] ?? Math.max(0, freshParsed.frameCount - 1),
      )
    }
  }

  const insertSuggestion = (item: AtSuggestion) => {
    const el = textareaRef.current
    const cursor = el?.selectionStart ?? value.length
    const before = value.slice(0, cursor)
    const after = value.slice(cursor)
    const replacedBefore = before.replace(/@[^\s\n@]{0,24}$/, '')
    const needsLeadingNewline =
      item.ownLine && replacedBefore.length > 0 && !replacedBefore.endsWith('\n')
    const needsTrailingNewline = item.ownLine && !after.startsWith('\n')
    const inserted = `${needsLeadingNewline ? '\n' : ''}${item.insert}${needsTrailingNewline ? '\n' : ''}`
    const next = `${replacedBefore}${inserted}${after}`
    onChange(next)
    setAtQuery(null)
    window.requestAnimationFrame(() => {
      if (!el) return
      const targetPos =
        replacedBefore.length + inserted.length - (item.insert.endsWith('""') ? 1 : 0)
      el.focus()
      el.setSelectionRange(targetPos, targetPos)
    })
  }

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      {/* Header Row: Title + Frame N · Chars/10,000 + Copy */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-caption font-medium text-cream/85">
          {label ?? t('v4.flow.guideLabel')}
        </span>
        <div className="flex items-center gap-2 text-micro text-cream/50 tabular-nums">
          <span className="rounded-pill bg-marquee/15 px-2 py-0.5 font-mono font-semibold text-marquee">
            {t('v6.frameCount', { count: parsed.frameCount })}
          </span>
          <span className="font-mono">
            {value.length.toLocaleString()} / {maxLength.toLocaleString()}
          </span>
          <button
            type="button"
            onClick={() => void copyAll()}
            className="inline-flex cursor-pointer items-center gap-1 rounded-sm bg-cream/[0.06] px-2 py-0.5 text-micro text-cream/75 hover:bg-cream/[0.12] hover:text-cream"
          >
            {copied ? <IconCheck size={11} className="text-saved" /> : null}
            <span>{copied ? t('v6.copiedScript') : t('v6.copyScript')}</span>
          </button>
        </div>
      </div>

      {/* Line-Numbered Script Editor + @ Autocomplete */}
      <div className="relative overflow-hidden rounded-card border border-cream/[0.1] bg-cream/[0.04] focus-within:border-marquee/55">
        <div className="grid grid-cols-[2.25rem_minmax(0,1fr)]">
          {/* Line numbers gutter */}
          <div
            aria-hidden="true"
            className="flex flex-col border-r border-cream/[0.06] bg-ink/40 py-2.5 pr-2 text-right font-mono text-micro leading-6 text-cream/30 select-none"
          >
            {Array.from({ length: lineCount }, (_, idx) => idx + 1).map((lineNum) => (
              <span key={`ln-${lineNum}`}>{lineNum}</span>
            ))}
          </div>
          <textarea
            ref={textareaRef}
            rows={Math.min(16, Math.max(6, lineCount))}
            maxLength={maxLength}
            value={value}
            onChange={(e) => handleTextChange(e.target.value, e.target.selectionStart)}
            onClick={(e) =>
              notifyCursorFrame(e.currentTarget.value, e.currentTarget.selectionStart)
            }
            onKeyUp={(e) => {
              if (e.key === 'Escape') {
                setAtQuery(null)
                return
              }
              notifyCursorFrame(e.currentTarget.value, e.currentTarget.selectionStart)
            }}
            placeholder={placeholder ?? t('v6.atHint')}
            className="w-full resize-y bg-transparent px-3 py-2.5 font-sans text-small leading-6 text-cream placeholder:text-cream/35 focus:outline-none"
          />
        </div>

        {/* Floating @ Autocomplete Menu (Frontia Tippy-style) */}
        {atQuery !== null && filtered.length > 0 && (
          <div className="border-t border-cream/[0.1] bg-ink-soft/98 p-2 backdrop-blur-md">
            <div className="flex flex-wrap gap-1.5">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault()
                    insertSuggestion(item)
                  }}
                  className={`cursor-pointer rounded-pill border px-2.5 py-1 text-micro transition-colors ${
                    item.group === 'protagonist'
                      ? 'border-marquee/40 bg-marquee/15 text-marquee hover:bg-marquee hover:text-ink'
                      : item.group === 'cast'
                        ? 'border-cream/15 bg-cream/[0.06] text-cream hover:border-marquee'
                        : 'border-saved/40 bg-saved/10 text-saved hover:bg-saved hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Live Syntax Warnings (Frontia Rules) */}
      {parsed.warnings.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-md border border-onair/35 bg-onair/10 px-3 py-2 text-micro text-cream/90">
          {parsed.warnings.slice(0, 3).map((w) => (
            <li key={`${w.line}:${w.kind}:${w.token}`}>
              {w.kind === 'inline-token-text'
                ? t('v6.warnInlineToken', { line: w.line, token: w.token })
                : w.kind === 'unknown-tag'
                  ? t('v6.warnUnknownTag', { line: w.line, token: w.token })
                  : t('v6.warnUnknownAsset', { line: w.line, token: w.token })}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
