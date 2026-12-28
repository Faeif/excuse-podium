import { CREATED_STORY_LIMITS as LIMITS, METER_LOOKS, type MeterLook } from '@ep/contracts'
import { addMeter, patchMeter, removeMeter, type StoryMeter } from '@ep/contracts/story-edit'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { play } from '../../sfx/sfx.ts'
import { Button } from '../../ui/Button.tsx'
import { Input } from '../../ui/Field.tsx'
import { Picker } from '../../ui/Picker.tsx'
import { Slider } from '../../ui/Slider.tsx'
import { MeterBar } from '../solo/MeterBar.tsx'
import { MeterMoment } from '../solo/MeterMoment.tsx'
import { LOOKS } from '../solo/meters.ts'
import { toPercent } from './ConditionEditor.tsx'
import { Labelled } from './Labelled.tsx'
import { useStudioContext } from './studioContext.ts'

const NO_LOOK = 'none'
/** How far the preview moves, in percent. */
const PREVIEW_STEP = 15

const TONES = ['text-drama', 'text-chaos', 'text-logic'] as const

/** What the player is trying to win over, under any name the creator likes. */
export function MetersPanel() {
  const { story, edit } = useStudioContext()
  const { t } = useTranslation('studio')
  return (
    <>
      <p className="text-small text-cream-dim">{t('meter.hint')}</p>
      {story.meters.map((meter, index) => (
        <MeterEditor key={meter.id} meter={meter} index={index} tone={TONES[index] ?? TONES[0]} />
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

function MeterEditor({ meter, index, tone }: { meter: StoryMeter; index: number; tone: string }) {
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
      <Labelled label={t('meter.about')}>
        <Input
          value={meter.about ?? ''}
          maxLength={LIMITS.label}
          placeholder={t('meter.aboutHint')}
          onChange={(event) => edit(patchMeter(id, { about: event.target.value }), `${id}-about`)}
        />
      </Labelled>
      <Picker<MeterLook | typeof NO_LOOK>
        label={t('meter.look')}
        value={meter.look ?? NO_LOOK}
        options={[
          { value: NO_LOOK, label: '🎯' },
          ...METER_LOOKS.map((look) => ({
            value: look,
            label: `${LOOKS[look]} ${t(`meter.looks.${look}`)}`,
          })),
        ]}
        onPick={(look) => edit(patchMeter(id, { look: look === NO_LOOK ? undefined : look }))}
      />
      {(['start', 'goal'] as const).map((field) => (
        <Slider
          key={field}
          label={t(`meter.${field}`)}
          min={-10}
          max={10}
          value={meter[field]}
          text={String(toPercent(meter[field]))}
          tone={tone}
          onChange={(level) => edit(patchMeter(id, { [field]: level }), `${id}-${field}`)}
        />
      ))}
      <MeterPreview meter={meter} index={index} />
      <Button size="sm" variant="ghost" onClick={() => edit(removeMeter(id))}>
        {t('meter.remove')}
      </Button>
    </section>
  )
}

/** The meter as players see it, resting and at the moment it moves. */
function MeterPreview({ meter, index }: { meter: StoryMeter; index: number }) {
  const { t } = useTranslation('studio')
  const [moves, setMoves] = useState(0)
  const start = toPercent(meter.start)
  const change = Math.min(PREVIEW_STEP, 100 - start)
  const shown = { ...meter, value: start, goal: toPercent(meter.goal), change: 0 }
  return (
    <div className="flex flex-col gap-2 rounded-md bg-ink p-3">
      <p className="font-display text-caption font-bold text-cream-dim">{t('meter.preview')}</p>
      {moves === 0 ? (
        <div>
          <MeterBar meter={shown} index={index} />
        </div>
      ) : (
        <MeterMoment
          key={moves}
          meters={[{ ...shown, value: start + change, change }]}
          onCue={play}
        />
      )}
      <Button size="sm" variant="secondary" onClick={() => setMoves(moves + 1)}>
        {t('meter.move')}
      </Button>
    </div>
  )
}
