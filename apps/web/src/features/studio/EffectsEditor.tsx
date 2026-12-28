import { STAGE_EFFECTS, STAGING_LIMITS, type StagedEffect, type StageEffectId } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { layerOf } from '../../stage/effects/catalogue.ts'
import { STAGE_SETS, type StageSetId } from '../../stage/effects/sets.ts'
import { Choice } from '../../ui/Choice.tsx'
import { Slider } from '../../ui/Slider.tsx'
import { IconButton } from './LinesEditor.tsx'
import { ToggleRow } from './ToggleRow.tsx'

const LAYERS = [...new Set(STAGE_EFFECTS.map(layerOf))]
const SETS = Object.keys(STAGE_SETS) as StageSetId[]
const POWERS = ['soft', 'normal', 'strong'] as const

interface EffectsEditorProps {
  /** What plays now, whoever chose it. */
  effects: readonly StagedEffect[]
  isChosen: boolean
  onChange: (effects: StagedEffect[], field?: string) => void
}

/** A whole feeling with one tap, or effect by effect with its own time and power. */
export function EffectsEditor({ effects, isChosen, onChange }: EffectsEditorProps) {
  const { t } = useTranslation('studio')
  const ids = effects.map(({ id }) => id)
  const toggle = (id: StageEffectId) =>
    onChange(ids.includes(id) ? effects.filter((other) => other.id !== id) : [...effects, { id }])
  const replace = (next: StagedEffect, field?: string) =>
    onChange(
      effects.map((other) => (other.id === next.id ? next : other)),
      field,
    )
  return (
    <>
      <fieldset className="min-w-0">
        <legend className="mb-1 font-display text-caption font-bold text-cream-dim">
          {t('direct.sets')}
        </legend>
        <div className="grid grid-cols-4 gap-1.5">
          {SETS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => onChange([...STAGE_SETS[id]])}
              className="min-h-11 cursor-pointer rounded-md bg-cream px-1 font-display text-label font-black text-ink hover:bg-marquee focus-visible:outline-3 focus-visible:outline-cream"
            >
              {t(`set.${id}`)}
            </button>
          ))}
        </div>
      </fieldset>
      <section aria-labelledby="playing-now" className="flex flex-col gap-2">
        <h3 id="playing-now" className="font-display text-caption font-bold text-cream-dim">
          {t(isChosen ? 'direct.playsChosen' : 'direct.playsItself')}
        </h3>
        {effects.length === 0 && <p className="text-small text-cream">{t('direct.still')}</p>}
        <ul className="flex flex-col gap-2">
          {effects.map((effect) => (
            <EffectRow
              key={effect.id}
              effect={effect}
              onChange={replace}
              onRemove={() => toggle(effect.id)}
            />
          ))}
        </ul>
      </section>
      {LAYERS.map((layer) => (
        <ToggleRow
          key={layer}
          label={t(`layer.${layer}`)}
          on={ids}
          isFull={effects.length >= STAGING_LIMITS.effects}
          options={STAGE_EFFECTS.filter((id) => layerOf(id) === layer).map((id) => ({
            value: id,
            label: t(`effect.${id}`),
          }))}
          onToggle={toggle}
        />
      ))}
    </>
  )
}

function EffectRow({
  effect,
  onChange,
  onRemove,
}: {
  effect: StagedEffect
  onChange: (effect: StagedEffect, field?: string) => void
  onRemove: () => void
}) {
  const { t } = useTranslation('studio')
  const { id, at = 0, power = 'normal' } = effect
  const name = t(`effect.${id}`)
  const percent = Math.round(at * 100)
  const starts =
    percent === 0
      ? t('direct.atStart')
      : percent === 100
        ? t('direct.atEnd')
        : t('direct.atPercent', { percent })
  return (
    <li className="flex flex-col gap-2 rounded-md border-2 border-cream/15 bg-ink-soft p-2 pl-3">
      <div className="flex items-center justify-between">
        <span className="font-display text-label font-black text-cream">{name}</span>
        <IconButton label={t('direct.remove', { name })} onClick={onRemove}>
          ✕
        </IconButton>
      </div>
      {/* Words move the whole time they are up. */}
      {layerOf(id) !== 'words' && (
        <>
          <Slider
            label={t('direct.starts')}
            value={percent}
            step={5}
            text={starts}
            onChange={(next) => onChange({ ...effect, at: next / 100 }, `at-${id}`)}
          />
          <Choice
            label={t('direct.power')}
            value={power}
            options={POWERS.map((value) => ({ value, label: t(`power.${value}`) }))}
            onPick={(next) => {
              const { power: _, ...rest } = effect
              onChange(next === 'normal' ? rest : { ...rest, power: next })
            }}
          />
        </>
      )}
    </li>
  )
}
