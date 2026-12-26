import type { StagedSpot, StageSpot } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { useStudioContext } from './studioContext.ts'
import { Thumb } from './Thumb.tsx'
import { useDirectedLine } from './useDirectedLine.ts'

/** The stage from above: the back row first, whoever is nearest to the audience last. */
const ROWS: readonly (readonly StageSpot[])[] = [
  ['back-left', 'back', 'back-right'],
  ['far-left', 'left', 'centre', 'right', 'far-right'],
  ['near'],
]

/** Who is on stage from this line on, and where: pick a person, then a place on the plan. */
export function StandEditor({
  stand,
  onChange,
}: {
  /** What this line changes. */
  stand: readonly StagedSpot[]
  onChange: (stand: StagedSpot[] | undefined) => void
}) {
  const { t } = useTranslation('studio')
  const { story } = useStudioContext()
  const { line, present } = useDirectedLine()
  const [picked, setPicked] = useState<string>()
  const isHere = (id: string | undefined) => story.cast.some((member) => member.id === id)
  const who = [picked, line?.who, present[0]?.id].find(isHere) ?? (story.cast[0]?.id as string)
  const others = stand.filter((one) => one.who !== who)
  const chosen = stand.find((one) => one.who === who)
  const put = (spot: StageSpot | null) => {
    const next = spot ? [...others, { who, spot }] : others
    onChange(next.length > 0 ? next : undefined)
  }
  const portraitOf = (id: string) => story.cast.find((member) => member.id === id)?.portrait ?? ''
  const spotButton = (spot: StageSpot) => {
    const standsHere = present.filter((one) => one.spot === spot)
    return (
      <button
        key={spot}
        type="button"
        aria-pressed={(chosen?.spot ?? present.find(({ id }) => id === who)?.spot) === spot}
        onClick={() => put(spot)}
        className="flex min-h-14 min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border-2 border-cream/15 bg-ink px-1 font-display text-micro font-bold text-cream-dim hover:border-cream/60 focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee aria-pressed:text-marquee"
      >
        <span className="flex h-6 items-center -space-x-2">
          {standsHere.map(({ id }) => (
            <span key={id} className="size-6 overflow-hidden rounded-pill bg-cream">
              <Thumb id={portraitOf(id)} />
            </span>
          ))}
        </span>
        <span className="max-w-full truncate">{t(`spot.${spot}`)}</span>
      </button>
    )
  }
  return (
    <>
      <Choice
        label={t('direct.standWho')}
        value={who}
        options={story.cast.map(({ id, name, portrait }) => ({
          value: id,
          label: name,
          picture: <Thumb id={portrait} />,
        }))}
        onPick={setPicked}
      />
      <p className="text-small text-cream-dim">{t('direct.standHint')}</p>
      <fieldset className="flex min-w-0 flex-col gap-1.5 rounded-card border-2 border-cream/15 bg-ink-soft p-2">
        <legend className="px-1 font-display text-caption font-bold text-cream-dim">
          {t('direct.plan')}
        </legend>
        {ROWS.map((row) => (
          <div
            key={row[0]}
            className={`grid gap-1.5 ${row.length === 5 ? 'grid-cols-5' : row.length === 3 ? 'mx-8 grid-cols-3' : 'mx-20'}`}
          >
            {row.map(spotButton)}
          </div>
        ))}
        <p className="text-center text-micro text-cream-dim">{t('direct.audience')}</p>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          aria-pressed={chosen?.spot === 'away'}
          onClick={() => put('away')}
        >
          {t('spot.away')}
        </Button>
        <Button size="sm" variant="ghost" disabled={!chosen} onClick={() => put(null)}>
          {t('direct.standFree')}
        </Button>
      </div>
    </>
  )
}
