import { assetSrcSet, assetUrl, sceneSoundOf } from '@ep/assets'
import { patchEnding, patchScene } from '@ep/contracts/story-edit'
import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { Air, MoodTint } from '../../stage/effects/Air.tsx'
import { SceneCast } from '../../stage/SceneCast.tsx'
import { Button } from '../../ui/Button.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { isLook, Script } from '../solo/Script.tsx'
import { StageCard } from '../solo/StageCard.tsx'
import { LibraryPicker } from './LibraryPicker.tsx'
import { isDrawn } from './library.ts'
import { chosen, useStudioContext } from './studioContext.ts'
import { useDirectedLine } from './useDirectedLine.ts'
import { useLinePreview } from './useLinePreview.ts'

/** The scene exactly as a player will see it, following whatever is being edited. */
export function StudioStage() {
  const studio = useStudioContext()
  const { story, edit, spot, goTo } = studio
  const { t } = useTranslation('studio')
  const [picking, setPicking] = useState(false)
  const { scene, member, ending } = chosen(studio)
  const { lines, at, line, place, direction, mood } = useDirectedLine()
  const { backdrop } = place
  const isEnding = spot.tab === 'endings'
  const stage = useRef<HTMLElement>(null)
  const { take, start } = useLinePreview(stage, line, direction, {
    placeName: place.name,
    isDirecting: spot.directing,
  })
  const [card, setCard] = useState<string | null>(null)
  const seeCard = useCallback(() => {
    setCard(null)
    start()
  }, [start])
  const speaker = spot.tab === 'cast' ? member.id : (line?.who ?? null)
  const name = story.cast.find(({ id }) => id === line?.who)?.name
  const turn = (step: number) => goTo({ tab: isEnding ? 'endings' : 'scenes', line: at + step })
  return (
    <section
      ref={stage}
      aria-label={t('stage.label')}
      className="relative isolate flex min-h-0 flex-1 flex-col justify-end overflow-hidden bg-ink"
    >
      {isDrawn(backdrop) && (
        <div data-stage="view" className="absolute inset-0 -z-20">
          <img
            key={backdrop}
            data-stage="picture"
            src={assetUrl(backdrop, 1024)}
            srcSet={assetSrcSet(backdrop)}
            sizes="(min-width: 1024px) 60vw, 100vw"
            alt=""
            className="size-full object-cover"
          />
        </div>
      )}
      <Air place={sceneSoundOf(backdrop)} mood={mood} />
      <div className="absolute inset-x-0 bottom-0 -z-10 h-1/2 bg-gradient-to-t from-ink/90 to-transparent" />
      <div
        data-stage="view"
        className={`absolute inset-0 -z-10 transition-opacity ${take?.direction.opening ? 'opacity-0' : ''}`}
      >
        <SceneCast
          actors={story.cast.map(({ id, name, portrait }) => ({
            id,
            name,
            asset: portrait.replace(/\.neutral$/, ''),
            pose: (id === line?.who && line.pose) || 'neutral',
          }))}
          speakerId={speaker}
          className="absolute inset-x-0 top-2 bottom-0"
        />
      </div>
      <MoodTint mood={mood} />
      <div
        data-stage="front"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-1 overflow-clip"
      />
      <div className="absolute inset-x-2 top-2 flex flex-wrap justify-end gap-2">
        {line && spot.tab !== 'cast' && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => (line.stage?.card ? setCard(line.stage.card) : start())}
          >
            <span aria-hidden="true">▶</span> {t('stage.watch')}
          </Button>
        )}
        <Button size="sm" variant="secondary" onClick={() => setPicking(true)}>
          {t('stage.changePlace')}
        </Button>
      </div>
      {card && <StageCard text={card} onDone={seeCard} />}
      {isEnding && !(spot.directing && line) ? (
        <p className="m-3 self-center rounded-card border-3 border-ink bg-cream px-5 py-3 text-center font-display text-title font-black text-ink">
          {keepThaiWords(ending.title || t('empty.title'))}
        </p>
      ) : (
        spot.tab !== 'cast' && (
          <div className="m-3 flex items-end gap-2">
            <StepButton label={t('stage.before')} disabled={at === 0} onClick={() => turn(-1)}>
              ‹
            </StepButton>
            <div className="flex min-w-0 flex-1 flex-col items-start gap-1 rounded-card border-3 border-ink bg-cream p-3 text-ink shadow-offset-ink">
              <Pill tone={name ? 'drama' : 'marquee'}>
                {name ?? t(line?.who === 'you' ? 'who.you' : 'who.narrator')}
              </Pill>
              <p className="line-clamp-3 font-display text-body font-bold lg:text-lead">
                {take ? (
                  <Script
                    key={take.ms}
                    text={keepThaiWords(line?.say ?? '')}
                    shown={line?.say.length ? Number.POSITIVE_INFINITY : 0}
                    look={take.direction.effects.map(({ id }) => id).find(isLook)}
                  />
                ) : (
                  keepThaiWords(line?.say || t('empty.line'))
                )}
              </p>
            </div>
            <StepButton
              label={t('stage.after')}
              disabled={at >= lines.length - 1}
              onClick={() => turn(1)}
            >
              ›
            </StepButton>
          </div>
        )
      )}
      {picking && (
        <LibraryPicker
          kind="backdrop"
          value={backdrop}
          onClose={() => setPicking(false)}
          onPick={(id) =>
            edit(
              isEnding
                ? patchEnding(ending.id, { backdrop: id })
                : patchScene(scene.id, { backdrop: id }),
            )
          }
        />
      )}
    </section>
  )
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled: boolean
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="size-11 shrink-0 cursor-pointer rounded-pill bg-ink/80 font-display text-title font-black text-cream hover:bg-ink focus-visible:outline-3 focus-visible:outline-cream disabled:opacity-30"
    >
      {children}
    </button>
  )
}
