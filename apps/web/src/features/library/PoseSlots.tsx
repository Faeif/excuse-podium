import { CAST_POSES, type CastPose } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Drawn } from './FitPreview.tsx'
import type { Import } from './useImport.ts'

interface PoseSlotsProps {
  bring: Import
  chosen: CastPose | undefined
  /** Expressions the character already has. */
  taken: readonly CastPose[]
  onChoose: (pose: CastPose) => void
}

const SLOT =
  'relative flex aspect-square w-full cursor-pointer items-center justify-center overflow-hidden rounded-md border-3 bg-cream/10'

/** One place per expression. Only the first has to be filled. */
export function PoseSlots({ bring, chosen, taken, onChoose }: PoseSlotsProps) {
  const { t } = useTranslation('studio')
  const { drawings, look, open, drop } = bring
  return (
    <ul className="grid grid-cols-4 gap-2">
      {CAST_POSES.filter((pose) => !taken.includes(pose)).map((pose) => {
        const drawing = drawings[pose]
        return (
          <li key={pose} className="relative flex flex-col gap-1 text-center">
            {drawing ? (
              <button
                type="button"
                aria-pressed={pose === chosen}
                aria-label={t(`pose.${pose}`)}
                onClick={() => onChoose(pose)}
                className={`${SLOT} border-ink hover:border-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee`}
              >
                <Drawn drawing={drawing} look={look} className="size-full" />
              </button>
            ) : (
              <label
                className={`${SLOT} border-dashed border-cream/30 font-display text-title text-cream-dim hover:border-marquee hover:text-marquee has-focus-visible:outline-3 has-focus-visible:outline-cream`}
              >
                +
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  aria-label={t('own.chooseFor', { pose: t(`pose.${pose}`) })}
                  onChange={(event) => void open([...(event.target.files ?? [])], pose)}
                  className="sr-only"
                />
              </label>
            )}
            <span aria-hidden="true" className="font-display text-caption font-bold">
              {t(`pose.${pose}`)}
            </span>
            {drawing && (
              <button
                type="button"
                aria-label={t('own.takeOut', { pose: t(`pose.${pose}`) })}
                onClick={() => drop(pose)}
                className="absolute -top-2 -right-2 flex size-11 cursor-pointer items-center justify-center focus-visible:outline-3 focus-visible:outline-cream"
              >
                <span className="flex size-7 items-center justify-center rounded-pill border-2 border-cream bg-ink text-caption">
                  ✕
                </span>
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
