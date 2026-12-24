import { type CastPose, STAGING_LIMITS } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { MOVE_SET_IDS, moveFrom } from '../../stage/effects/moveSets.ts'
import { frameAt, moveAt, timeOf } from '../../stage/effects/moves.ts'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Slider } from '../../ui/Slider.tsx'
import { Switch } from '../../ui/Switch.tsx'
import { ownIn } from '../library/libraryApi.ts'
import { posesOf } from './library.ts'
import { OwnMoves } from './OwnMoves.tsx'
import { useStudioContext } from './studioContext.ts'
import { Thumb } from './Thumb.tsx'
import { useMover } from './useMover.ts'

const AS_SAID = '' as const
const DIMENSIONS = [
  { key: 'x', min: -150, max: 150 },
  { key: 'y', min: -100, max: 100 },
  { key: 'size', min: 20, max: 300 },
  { key: 'tilt', min: -180, max: 180 },
] as const

/** Everything dragging does, in numbers: who moves, and where they are at the chosen frame. */
export function MovesEditor() {
  const { t } = useTranslation('studio')
  const { story, spot, library } = useStudioContext()
  const { mover, move, placing, stands, frame, frames, isKey, isMoved, setMove, place, goTo } =
    useMover()
  const hasEarlierFace = frame > 0 && moveAt(move, timeOf(frame - 1, frames)).pose !== undefined
  const portrait = story.cast.find(({ id }) => id === mover)?.portrait ?? ''
  const poses = posesOf(portrait, ownIn(library.state).pictures)
  const isFull = move.keys.length >= STAGING_LIMITS.keys && !isKey
  return (
    <>
      <Choice
        label={t('moves.who')}
        value={mover}
        options={story.cast.map(({ id, name, portrait }) => ({
          value: id,
          label: name,
          picture: <Thumb id={portrait} />,
        }))}
        onPick={(next) => goTo({ mover: next })}
      />
      <fieldset className="min-w-0">
        <legend className="mb-1 font-display text-caption font-bold text-cream-dim">
          {t('moves.sets')}
        </legend>
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-3">
          {MOVE_SET_IDS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setMove(mover, moveFrom(id, { who: mover, stands, frames }))
                goTo({ replay: spot.replay + 1 })
              }}
              className="min-h-11 cursor-pointer rounded-md bg-cream px-1 font-display text-label font-black text-ink hover:bg-marquee focus-visible:outline-3 focus-visible:outline-cream"
            >
              {t(`moveSet.${id}`)}
            </button>
          ))}
        </div>
      </fieldset>
      <OwnMoves />
      <section aria-labelledby="this-frame" className="flex flex-col gap-2">
        <h3 id="this-frame" className="font-display text-body font-black">
          {t('moves.atFrame', { frame })}
        </h3>
        <p className="text-small text-cream-dim">
          {t(isFull ? 'moves.full' : 'moves.hint', { count: STAGING_LIMITS.keys })}
        </p>
        <fieldset disabled={isFull} className="contents">
          {DIMENSIONS.map(({ key, min, max }) => {
            const value = Math.round(placing[key])
            return (
              <Slider
                key={key}
                label={t(`moves.${key}`)}
                min={min}
                max={max}
                value={value}
                text={key === 'tilt' ? `${value}°` : `${value}%`}
                onChange={(next) => place({ [key]: next }, key)}
              />
            )
          })}
          {poses.length > 1 && (
            <Choice<CastPose | ''>
              label={t('line.pose')}
              value={placing.pose ?? AS_SAID}
              options={[
                // A face stays until another one, so there is no way back to the one in the script.
                ...(hasEarlierFace ? [] : [{ value: AS_SAID, label: t('moves.asSaid') }]),
                ...poses.map((value) => ({ value, label: t(`pose.${value}`) })),
              ]}
              onPick={(next) => place({ pose: next || undefined }, 'pose')}
            />
          )}
        </fieldset>
        <Button
          size="sm"
          variant="secondary"
          disabled={!isKey}
          onClick={() =>
            setMove(mover, {
              ...move,
              keys: move.keys.filter(({ at }) => frameAt(at, frames) !== frame),
            })
          }
        >
          {t('moves.removeKey')}
        </Button>
      </section>
      <Switch
        isOn={move.jerky ?? false}
        onChange={(jerky) =>
          isMoved && setMove(mover, { who: mover, keys: move.keys, ...(jerky && { jerky }) })
        }
      >
        <span className="block font-display text-label font-bold">{t('moves.jerky')}</span>
        <span className="text-small text-cream-dim">{t('moves.jerkyHint')}</span>
      </Switch>
    </>
  )
}
