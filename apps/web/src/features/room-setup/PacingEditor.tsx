import { ROOM_PACING_BOUNDS, type RoomPacing, STANDARD_PACING } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Choice } from '../../ui/Choice.tsx'
import { Slider } from '../../ui/Slider.tsx'

type PresetId = 'quick' | 'standard' | 'relaxed'

const PRESETS: readonly { id: PresetId; pacing: RoomPacing }[] = [
  {
    id: 'quick',
    pacing: { sabotage: 15, prep: 20, record: 15, sabotagePerJuror: 1, sabotagePerDefendant: 2 },
  },
  { id: 'standard', pacing: STANDARD_PACING },
  {
    id: 'relaxed',
    pacing: { sabotage: 40, prep: 60, record: 30, sabotagePerJuror: 3, sabotagePerDefendant: 3 },
  },
]

const FIELDS = [
  { key: 'sabotage', unit: 'seconds' },
  { key: 'prep', unit: 'seconds' },
  { key: 'record', unit: 'seconds' },
  { key: 'sabotagePerJuror', unit: 'cards' },
  { key: 'sabotagePerDefendant', unit: 'cards' },
] as const satisfies readonly { key: keyof RoomPacing; unit: 'seconds' | 'cards' }[]

function samePacing(a: RoomPacing, b: RoomPacing): boolean {
  return FIELDS.every(({ key }) => a[key] === b[key])
}

/** Phase timers and sabotage card limits a host can tune per room. */
export function PacingEditor({
  pacing,
  onChange,
}: {
  pacing: RoomPacing
  onChange: (pacing: RoomPacing) => void
}) {
  const { t } = useTranslation('entry')
  const matched = PRESETS.find((preset) => samePacing(preset.pacing, pacing))?.id
  const summary = t('pacing.summary', {
    prep: pacing.prep,
    record: pacing.record,
    cards: pacing.sabotagePerJuror,
  })

  return (
    <details className="border-b-2 border-cream/10 px-4 py-3 text-cream">
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 font-bold">
        {t('pacing.title')}
        <span className="text-small font-normal text-cream-dim">{summary}</span>
      </summary>
      <div className="mt-2 flex flex-col gap-4">
        <Choice
          label={t('pacing.presets')}
          options={PRESETS.map((preset) => ({
            value: preset.id,
            label: t(`pacing.preset.${preset.id}`),
          }))}
          value={matched}
          onPick={(id) => {
            const chosen = PRESETS.find((preset) => preset.id === id)
            if (chosen) onChange(chosen.pacing)
          }}
        />
        {FIELDS.map(({ key, unit }) => {
          const { min, max, step } = ROOM_PACING_BOUNDS[key]
          const value = pacing[key]
          return (
            <Slider
              key={key}
              label={t(`pacing.field.${key}`)}
              min={min}
              max={max}
              step={step}
              value={value}
              text={t(`pacing.unit.${unit}`, { count: value })}
              onChange={(next) => onChange({ ...pacing, [key]: next })}
            />
          )
        })}
      </div>
    </details>
  )
}
