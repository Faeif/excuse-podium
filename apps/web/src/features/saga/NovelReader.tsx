import type { ResolvedSagaFrame, SagaChoice } from '@ep/contracts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import type { PublicSagaSpec } from './sagaApi.ts'

export type NovelPaperTheme = 'sepia' | 'charcoal' | 'white'
export type NovelFontFamily = 'sans' | 'serif'
export type NovelFontSize = 'sm' | 'md' | 'lg' | 'xl'

const SIZE_CLASSES: Record<NovelFontSize, string> = {
  sm: 'text-body leading-[1.95]',
  md: 'text-lead leading-[2.05]',
  lg: 'text-title leading-[2.05]',
  xl: 'text-heading leading-[2.0]',
}

const MAX_WINDOW_FRAMES = 180

export function NovelReader({
  saga,
  frames,
  choices,
  streaming,
  protagonistName,
  onSelectChoice,
}: {
  saga: PublicSagaSpec
  frames: readonly ResolvedSagaFrame[]
  choices: readonly SagaChoice[]
  streaming: boolean
  protagonistName: string
  onSelectChoice: (choice: SagaChoice) => void
}) {
  const { t } = useTranslation('solo')
  const [theme, setTheme] = useState<NovelPaperTheme>('sepia')
  const [fontFamily, setFontFamily] = useState<NovelFontFamily>('sans')
  const [fontSize, setFontSize] = useState<NovelFontSize>('md')
  const endRef = useRef<HTMLDivElement>(null)

  const nodeTitleMap = useMemo(
    () => new Map(saga.eventGraph.nodes.map((n) => [n.id, n.title])),
    [saga.eventGraph.nodes],
  )
  const cgCaptionMap = useMemo(
    () => new Map(saga.eventCgs.map((c) => [c.id, c.caption])),
    [saga.eventCgs],
  )

  const windowed = useMemo(
    () => (frames.length > MAX_WINDOW_FRAMES ? frames.slice(-MAX_WINDOW_FRAMES) : frames),
    [frames],
  )

  // Group frames into sequential chapters whenever eventNodeId changes
  const chapters = useMemo(() => {
    const out: Array<{
      chapterNum: number
      nodeId: string
      title: string
      items: ResolvedSagaFrame[]
    }> = []
    for (const f of windowed) {
      const last = out.at(-1)
      if (!last || last.nodeId !== f.eventNodeId) {
        out.push({
          chapterNum: out.length + 1,
          nodeId: f.eventNodeId,
          title: nodeTitleMap.get(f.eventNodeId) ?? f.eventNodeId,
          items: [f],
        })
      } else {
        last.items.push(f)
      }
    }
    return out
  }, [windowed, nodeTitleMap])

  useEffect(() => {
    if (frames.length === 0) return
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [frames.length])

  const paperClass =
    theme === 'sepia'
      ? 'novel-paper-sepia'
      : theme === 'white'
        ? 'novel-paper-white'
        : 'novel-paper-charcoal'
  const isDark = theme === 'charcoal'
  const fontClass = fontFamily === 'serif' ? 'font-novel-serif' : 'font-novel'

  return (
    <main className={`relative z-30 flex flex-1 flex-col overflow-hidden ${paperClass}`}>
      {/* Slim Book Typography Toolbar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-micro ${
          isDark
            ? 'border-cream/10 bg-ink/85 text-cream-dim'
            : 'border-ink/10 bg-paper/70 text-ink/75'
        }`}
      >
        <div className="flex items-center gap-1.5">
          {(['sepia', 'charcoal', 'white'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTheme(k)}
              className={`cursor-pointer rounded-pill border px-2.5 py-1 font-display font-bold transition-colors ${
                theme === k
                  ? 'border-marquee bg-marquee text-ink'
                  : isDark
                    ? 'border-cream/15 hover:border-cream/40'
                    : 'border-ink/20 hover:border-ink/50'
              }`}
            >
              {t(`saga.novelThemes.${k}`)}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            {(['sans', 'serif'] as const).map((ff) => (
              <button
                key={ff}
                type="button"
                onClick={() => setFontFamily(ff)}
                className={`cursor-pointer rounded-md border px-2 py-0.5 font-display font-bold ${
                  fontFamily === ff
                    ? 'border-marquee bg-marquee text-ink'
                    : isDark
                      ? 'border-cream/15'
                      : 'border-ink/20'
                }`}
              >
                {ff === 'sans' ? t('saga.novelFontSans') : t('saga.novelFontSerif')}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            {(['sm', 'md', 'lg', 'xl'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setFontSize(sz)}
                className={`cursor-pointer rounded-md border px-2 py-0.5 font-mono font-bold uppercase ${
                  fontSize === sz
                    ? 'border-marquee bg-marquee text-ink'
                    : isDark
                      ? 'border-cream/15'
                      : 'border-ink/20'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Single-Column Print Book Page (Zero Chat Boxes!) */}
      <div className="flex-1 overflow-y-auto px-5 py-8 sm:px-8 [scrollbar-width:thin]">
        <article
          className={`mx-auto flex w-full max-w-[64ch] flex-col gap-6 ${fontClass} ${SIZE_CLASSES[fontSize]}`}
        >
          {chapters.map((chapter) => (
            <section
              key={`${chapter.chapterNum}-${chapter.nodeId}`}
              className="novel-cv-auto flex flex-col gap-4"
            >
              {/* Ornamental Chapter Divider */}
              <header className="my-4 flex flex-col items-center gap-1.5 text-center">
                <span
                  className={`font-display text-micro font-bold tracking-[0.22em] uppercase ${
                    isDark ? 'text-marquee/80' : 'text-ink/55'
                  }`}
                >
                  ✦ {t('saga.novelChapter', { num: chapter.chapterNum })} ✦
                </span>
                <h2 className="font-display text-title font-black tracking-tight">
                  {keepThaiWords(chapter.title)}
                </h2>
                <span
                  className={`mt-1 h-px w-20 ${isDark ? 'bg-cream/20' : 'bg-ink/20'}`}
                  aria-hidden="true"
                />
              </header>

              {chapter.items.map((frame) => {
                const { beat, media } = frame
                const speakerLabel =
                  beat.speaker === 'player' ? protagonistName : (beat.speakerName ?? beat.speaker)

                return (
                  <div key={frame.frameIndex} className="flex flex-col gap-3">
                    {/* Borderless Light-Novel Insert Plate (Event CG) */}
                    {media.cgUrl && (
                      <figure className="my-3 flex flex-col items-center gap-2">
                        <img
                          src={media.cgUrl}
                          alt={beat.cgId ? (cgCaptionMap.get(beat.cgId) ?? '') : ''}
                          loading="lazy"
                          decoding="async"
                          className="max-h-[420px] w-full rounded-sm object-cover shadow-float"
                        />
                        {beat.cgId && cgCaptionMap.get(beat.cgId) && (
                          <figcaption
                            className={`text-center text-caption italic ${
                              isDark ? 'text-cream-dim/75' : 'text-ink/60'
                            }`}
                          >
                            {keepThaiWords(cgCaptionMap.get(beat.cgId) ?? '')}
                          </figcaption>
                        )}
                      </figure>
                    )}

                    {beat.kind === 'dialogue' ? (
                      <p className="my-0.5 pl-3 font-medium">
                        <span>“{keepThaiWords(beat.text.replace(/^[“"]|[”"]$/g, ''))}”</span>
                        {speakerLabel && (
                          <span
                            className={`ml-2 font-display text-small font-bold ${
                              isDark ? 'text-marquee' : 'text-onair'
                            }`}
                          >
                            — {speakerLabel}
                          </span>
                        )}
                      </p>
                    ) : beat.kind === 'thought' ? (
                      <p
                        className={`indent-8 italic ${
                          isDark ? 'text-cream-dim/85' : 'text-ink/70'
                        }`}
                      >
                        {keepThaiWords(beat.text)}
                      </p>
                    ) : beat.kind === 'system' ? (
                      <p
                        className={`my-2 border-y py-2.5 text-center font-display text-small font-bold ${
                          isDark ? 'border-marquee/30 text-marquee' : 'border-ink/20 text-ink/85'
                        }`}
                      >
                        {keepThaiWords(beat.text)}
                      </p>
                    ) : (
                      <p className="indent-8">{keepThaiWords(beat.text)}</p>
                    )}
                  </div>
                )
              })}
            </section>
          ))}

          {/* Print-Novel Branch Choices at End of Page */}
          {!streaming && choices.length > 0 && (
            <div
              className={`mt-6 flex flex-col gap-2.5 border-t pt-6 ${
                isDark ? 'border-cream/15' : 'border-ink/15'
              }`}
            >
              {choices.map((ch, idx) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onSelectChoice(ch)}
                  className={`flex w-full cursor-pointer items-baseline gap-3 rounded-xl border px-4 py-3 text-left font-display text-small font-bold transition-colors ${
                    isDark
                      ? 'border-cream/20 bg-ink-soft/70 text-cream hover:border-marquee hover:text-marquee'
                      : 'border-ink/20 bg-paper/80 text-ink hover:border-ink hover:bg-marquee/25'
                  }`}
                >
                  <span className="font-mono text-caption opacity-65">{idx + 1}.</span>
                  <span>{keepThaiWords(ch.label)}</span>
                </button>
              ))}
            </div>
          )}

          <div ref={endRef} className="h-8" />
        </article>
      </div>
    </main>
  )
}
