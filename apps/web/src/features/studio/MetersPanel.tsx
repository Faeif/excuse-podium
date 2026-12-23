import { CREATED_STORY_LIMITS as LIMITS } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Input } from '../../ui/Field.tsx'
import { toPercent } from './ConditionEditor.tsx'
import { Labelled } from './Labelled.tsx'
import { addMeter, patchMeter, removeMeter, type StoryMeter } from './storyEdit.ts'
import { useStudioContext } from './studioContext.ts'

const TONES = ['accent-drama', 'accent-chaos', 'accent-logic'] as const

/** What the player is trying to win over, under any name the creator likes. */
export function MetersPanel() {
  const { story, edit } = useStudioContext()
  const { t } = useTranslation('studio')
  return (
    <>
      <p className="text-small text-cream-dim">{t('meter.hint')}</p>
      {story.meters.map((meter, index) => (
        <MeterEditor key={meter.id} meter={meter} tone={TONES[index] ?? TONES[0]} />
      ))}
      <Button
        size="sm"
        disabled={story.meters.length >= LIMITS.meters}
        onClick={() => edit(addMeter(''))}
      >
        {t('meter.add')}
      </Button>
    </>
  )
}

function MeterEditor({ meter, tone }: { meter: StoryMeter; tone: string }) {
  const { edit } = useStudioContext()
  const { t } = useTranslation('studio')
  const { id, label } = meter
  return (
    <section className="flex flex-col gap-3 rounded-md border-2 border-cream/15 bg-ink-soft p-3">
      <Labelled label={t('meter.name')}>
        <Input
          value={label}
          maxLength={LIMITS.name}
          placeholder={t('meter.nameHint')}
          onChange={(event) => edit(patchMeter(id, { label: event.target.value }), `${id}-label`)}
        />
      </Labelled>
      {(['start', 'goal'] as const).map((field) => (
        <Labelled key={field} label={t(`meter.${field}`, { value: toPercent(meter[field]) })}>
          <input
            type="range"
            min={-10}
            max={10}
            value={meter[field]}
            aria-valuetext={String(toPercent(meter[field]))}
            onChange={(event) =>
              edit(patchMeter(id, { [field]: Number(event.target.value) }), `${id}-${field}`)
            }
            className={`h-11 w-full cursor-pointer ${tone}`}
          />
        </Labelled>
      ))}
      <Button size="sm" variant="ghost" onClick={() => edit(removeMeter(id))}>
        {t('meter.remove')}
      </Button>
    </section>
  )
}
