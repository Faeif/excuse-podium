import type { StoryOpening } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { LinesEditor } from './LinesEditor.tsx'
import { useStudioContext } from './studioContext.ts'

/** How a part opens for each way the one before may have ended. */
export function PartEditor() {
  const { story, edit, tryOpening } = useStudioContext()
  const { t } = useTranslation('studio')
  const { follows } = story
  if (!follows) return null
  const change = (index: number, lines: StoryOpening['lines'], field?: string) =>
    edit(
      (now) =>
        now.follows
          ? {
              ...now,
              follows: {
                ...now.follows,
                openings: now.follows.openings.map((opening, i) =>
                  i === index ? { ...opening, lines } : opening,
                ),
              },
            }
          : now,
      field,
    )
  return (
    <section aria-label={t('part.heading')} className="flex flex-col gap-3">
      <div>
        <h3 className="font-display text-label font-bold">
          {t('part.heading', { part: follows.part })}
        </h3>
        <p className="text-small text-cream-dim">{t('part.hint', { title: follows.title })}</p>
      </div>
      {follows.openings.map(({ ending, title, lines }, index) => (
        <fieldset
          key={ending ?? 'else'}
          className="flex min-w-0 flex-col gap-2 rounded-card border-2 border-cream/15 p-3"
        >
          <legend className="px-1 font-display text-caption font-bold text-marquee">
            {ending ? t('part.after', { ending: title || ending }) : t('part.otherwise')}
          </legend>
          <LinesEditor
            lines={lines}
            field={`opening-${index}`}
            onChange={(next, field) => change(index, next, field)}
          />
          <Button size="sm" variant="secondary" onClick={() => tryOpening(ending)}>
            ▶ {t('part.try')}
          </Button>
        </fieldset>
      ))}
    </section>
  )
}
