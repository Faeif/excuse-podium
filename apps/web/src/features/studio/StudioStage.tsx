import { assetUrl, sceneSoundOf } from '@ep/assets'
import type { Staging } from '@ep/contracts'
import { patchEnding, patchScene } from '@ep/contracts/story-edit'
import { useCallback, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { Air, MoodTint } from '../../stage/effects/Air.tsx'
import { timeOf } from '../../stage/effects/moves.ts'
import { OwnEffects } from '../../stage/effects/OwnEffects.tsx'
import { useMoves } from '../../stage/effects/useMoves.ts'
import { HeldUp } from '../../stage/HeldUp.tsx'
import { PlacePicture } from '../../stage/PlacePicture.tsx'
import { plateForStagePreset } from '../../stage/renderers/stagePlates.ts'
import { SceneCast } from '../../stage/SceneCast.tsx'
import type { OnStage } from '../../stage/standing.ts'
import { LazyThreeStage } from '../../stage/three/LazyThreeStage.tsx'
import { Button } from '../../ui/Button.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { usePreferences } from '../settings/preferencesStore.ts'
import { BeforeLine } from '../solo/BeforeLine.tsx'
import { letterTimes, splitLetters } from '../solo/lineReveal.ts'
import { isLook, Script } from '../solo/Script.tsx'
import { Spoken } from '../solo/Spoken.tsx'
import { DockEdge } from './DockEdge.tsx'
import { LibraryPicker } from './LibraryPicker.tsx'
import { isDrawn } from './library.ts'
import { MoverHandle } from './MoverHandle.tsx'
import { chosen, useStudioContext } from './studioContext.ts'
import { ThingHandles } from './ThingHandles.tsx'
import { Timeline } from './Timeline.tsx'
import { useDirectedLine } from './useDirectedLine.ts'
import { useDragRecorder } from './useDragRecorder.ts'
import { useLinePreview } from './useLinePreview.ts'
import { useMover } from './useMover.ts'

/** The scene exactly as a player will see it, following whatever is being edited. */
export function StudioStage() {
  const studio = useStudioContext()
  const { story, edit, spot, goTo, onEffectEnd } = studio
  const { effects } = usePreferences()
  const { t } = useTranslation('studio')
  const [picking, setPicking] = useState(false)
  const { scene, member, ending } = chosen(studio)
  const { lines, at, line, place, direction, mood, present } = useDirectedLine()
  const { backdrop, things } = place
  const isEnding = spot.tab === 'endings'
  const stage = useRef<HTMLElement>(null)
  // Turning a knob plays the line again, like every other change to how it is staged.
  const played = line?.stage?.own?.map(({ id, at }) => [
    at,
    story.effects?.find((effect) => effect.id === id),
  ])
  const ownLook = JSON.stringify(played)
  const { take, start, stop } = useLinePreview(stage, line, direction, {
    placeName: place.name,
    // Moving somebody is seen as it happens; the rest would only be in the way.
    isDirecting: spot.directing !== null && spot.directing !== 'moves',
    replay: spot.replay,
    own: ownLook,
  })
  const mover = useMover()
  const isMoving = spot.directing === 'moves' && line !== undefined
  const drag = useDragRecorder(stage, mover, { onStart: start, onEnd: stop })
  const isDragged = drag.recording === 'on'
  const shownMoves = isMoving ? mover.shown : line?.stage?.moves
  // A recorded drag carries them itself.
  const moves = useMemo(
    () => shownMoves?.filter(({ who }) => !isDragged || who !== mover.mover),
    [shownMoves, isDragged, mover.mover],
  )
  const isPlaying = take !== null && take.direction === direction
  const poses = useMoves(stage, moves, {
    run: take,
    ms: mover.ms,
    // Left alone, a line shows how it ends.
    still: isPlaying ? undefined : isMoving ? timeOf(mover.frame, mover.frames) : 1,
  })
  const isPlaced = (id: string) => shownMoves?.some(({ who }) => who === id) ?? false
  const [before, setBefore] = useState<Pick<Staging, 'clip' | 'card'> | null>(null)
  const passBefore = useCallback(() => {
    setBefore(null)
    start()
  }, [start])
  const watch = ({ clip, card }: Staging = {}) =>
    clip || card ? setBefore({ clip, card }) : start()
  // Whoever is being moved is there, or there would be nothing to take hold of.
  const joins = isMoving && !present.some(({ id }) => id === mover.mover)
  const onStage = joins ? [...present, { id: mover.mover }] : present
  const shown: readonly OnStage[] =
    spot.tab === 'cast' ? story.cast.map(({ id }) => ({ id })) : onStage
  const speaker = spot.tab === 'cast' ? member.id : (line?.who ?? null)
  const name = story.cast.find(({ id }) => id === line?.who)?.name
  const turn = (step: number) => goTo({ tab: isEnding ? 'endings' : 'scenes', line: at + step })
  const stage3dVisual =
    !isEnding && scene.stageVisual?.kind === 'stage-3d' ? scene.stageVisual : undefined
  const presetPlate = plateForStagePreset(stage3dVisual?.preset)
  const threeActors = shown.flatMap(({ id }) => {
    const known = story.cast.find((one) => one.id === id)
    if (known?.visual?.kind !== 'blocky-3d') return []
    const pose = poses[id] ?? ((id === line?.who && line.pose) || 'neutral')
    return [
      { id, name: known.name, config: known.visual, pose, isSpeaking: isPlaying && id === speaker },
    ]
  })
  const showThreeStage = Boolean(stage3dVisual && (!presetPlate || threeActors.length > 0))
  return (
    <>
      <section
        ref={stage}
        aria-label={t('stage.label')}
        className={`relative isolate flex min-h-0 flex-1 flex-col justify-end overflow-hidden bg-ink ${spot.asPhone ? 'lg:aspect-[9/16] lg:self-center lg:rounded-card lg:border-3 lg:border-cream/30' : ''}`}
      >
        {showThreeStage && stage3dVisual ? (
          <div data-stage="view" className="@container-size absolute inset-0 -z-20">
            <LazyThreeStage
              stageVisual={stage3dVisual}
              actors={threeActors.map((actor, slotIndex) => ({
                ...actor,
                slotIndex,
                slotCount: threeActors.length,
              }))}
              className="size-full"
            />
          </div>
        ) : presetPlate ? (
          <div data-stage="view" className="@container-size absolute inset-0 -z-20">
            <img src={assetUrl(presetPlate, 1024)} alt="" className="size-full object-cover" />
          </div>
        ) : (
          isDrawn(backdrop) && (
            <div data-stage="view" className="@container-size absolute inset-0 -z-20">
              <PlacePicture
                key={backdrop}
                backdrop={backdrop}
                things={things}
                sizes="(min-width: 1024px) 60vw, 150vh"
              />
            </div>
          )
        )}
        <Air place={sceneSoundOf(backdrop)} mood={mood} />
        <div className="absolute inset-x-0 bottom-0 -z-10 h-1/2 bg-gradient-to-t from-ink/90 to-transparent" />
        <div
          data-stage="view"
          className={`absolute inset-0 -z-10 transition-opacity ${take?.direction.opening ? 'opacity-0' : ''}`}
        >
          <SceneCast
            actors={shown.flatMap(({ id, spot }) => {
              const known = story.cast.find((one) => one.id === id)
              if (!known) return []
              if (showThreeStage && known.visual?.kind === 'blocky-3d') {
                return []
              }
              const pose = poses[id] ?? ((id === line?.who && line.pose) || 'neutral')
              const asset = known.portrait.replace(/\.neutral$/, '')
              const customRig =
                known.visual?.kind === 'custom-2d'
                  ? story.rigs?.find((r) => r.id === (known.visual as { rigId: string }).rigId)
                  : undefined
              return {
                id,
                name: known.name,
                asset,
                visual: known.visual,
                customRig,
                pose,
                isPlaced: isPlaced(id),
                spot,
              }
            })}
            speakerId={speaker}
            isNarrow={spot.asPhone}
            className="absolute inset-x-0 top-2 bottom-0"
          />
        </div>
        {line?.stage?.show && <HeldUp key={line.stage.show} asset={line.stage.show} />}
        <MoodTint mood={mood} />
        <div
          data-stage="front"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-1 overflow-clip"
        />
        {take && effects === 'full' && (
          <OwnEffects
            stage={stage}
            effects={story.effects}
            line={line}
            run={take}
            lineMs={take.ms}
            onEnd={onEffectEnd}
          />
        )}
        {spot.tab === 'scenes' && !spot.directing && things && (
          <ThingHandles scene={scene.id} things={things} />
        )}
        {isMoving && (!isPlaying || isDragged) && (
          <MoverHandle
            stage={stage}
            mover={mover}
            isRecording={drag.recording !== 'off'}
            hand={drag.hand}
            onRecord={drag.begin}
            onLetGo={drag.letGo}
          />
        )}
        <div
          className={`absolute inset-x-2 top-2 flex flex-wrap justify-end gap-2 ${isMoving ? 'hidden' : ''}`}
        >
          {line && spot.tab !== 'cast' && (
            <Button size="sm" variant="secondary" onClick={() => watch(line.stage)}>
              <span aria-hidden="true">▶</span> {t('stage.watch')}
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => setPicking(true)}>
            {t('stage.changePlace')}
          </Button>
        </div>
        {before && <BeforeLine {...before} hasSound onDone={passBefore} />}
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
                  {name && line?.say && !isMoving ? (
                    <Spoken
                      key={take?.ms}
                      text={keepThaiWords(line.say)}
                      look={take?.direction.effects.map(({ id }) => id).find(isLook)}
                      isInline
                    />
                  ) : take ? (
                    <Script
                      key={take.ms}
                      text={keepThaiWords(line?.say ?? '')}
                      shown={line?.say.length ? Number.POSITIVE_INFINITY : 0}
                      look={take.direction.effects.map(({ id }) => id).find(isLook)}
                    />
                  ) : (
                    <SaidBy
                      text={keepThaiWords(line?.say || t('empty.line'))}
                      ms={
                        isMoving
                          ? (mover.frame / mover.frames) * mover.ms
                          : Number.POSITIVE_INFINITY
                      }
                    />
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
      {isMoving && (
        <>
          <DockEdge />
          <Timeline
            mover={mover}
            direction={direction}
            playingMs={isPlaying ? take.ms : null}
            recording={drag.recording}
            onPlay={start}
            onRecord={drag.toggle}
          />
        </>
      )}
    </>
  )
}

/** The line as far as it is said by then, so that a move can be timed to a word. */
function SaidBy({ text, ms }: { text: string; ms: number }) {
  const said = letterTimes(text, 'normal').filter((time) => time <= ms).length
  const letters = splitLetters(text)
  return (
    <>
      {letters.slice(0, said).join('')}
      <span className="opacity-30">{letters.slice(said).join('')}</span>
    </>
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
