import { optionsOf, type StoryCondition } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Select } from '../../ui/Field.tsx'
import { IconButton } from './LinesEditor.tsx'
import { useStudioContext } from './studioContext.ts'

const MAX_PARTS = 3
const LEVELS = Array.from({ length: 21 }, (_, index) => index - 10)
/** Creators and players see meters from 0 to 100. */
export const toPercent = (level: number) => 50 + level * 5

type MeterRule = StoryCondition['meters'][number]

interface ConditionEditorProps {
  label: string
  value: StoryCondition | undefined
  /** An answer cannot depend on itself. */
  except?: string
  onChange: (value: StoryCondition | undefined) => void
}

/** "When this meter reaches 70, and they picked that answer", built from drop-downs. */
export function ConditionEditor({ label, value, except, onChange }: ConditionEditorProps) {
  const { story } = useStudioContext()
  const { t } = useTranslation('studio')
  const { meters, picked } = value ?? { meters: [], picked: [] }
  const set = (next: StoryCondition) =>
    onChange(next.meters.length + next.picked.length > 0 ? next : undefined)
  const answers = story.scenes.flatMap(optionsOf).filter(({ id }) => id !== except)
  const freeMeter = story.meters.find(({ id }) => !meters.some((rule) => rule.id === id))
  const freeAnswer = answers.find(({ id }) => !picked.includes(id))
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1 font-display text-caption font-bold text-cream-dim">{label}</legend>
      {meters.map((rule, index) => (
        <MeterRuleRow
          key={rule.id}
          rule={rule}
          onChange={(next) =>
            set({ picked, meters: meters.map((other, i) => (i === index ? next : other)) })
          }
          onRemove={() => set({ picked, meters: meters.filter((other) => other !== rule) })}
        />
      ))}
      {picked.map((id) => (
        <div key={id} className="flex items-center gap-1">
          <Select
            value={id}
            aria-label={t('when.picked')}
            onChange={(event) =>
              set({
                meters,
                picked: picked.map((other) => (other === id ? event.target.value : other)),
              })
            }
          >
            {answers
              .filter((answer) => answer.id === id || !picked.includes(answer.id))
              .map((answer) => (
                <option key={answer.id} value={answer.id}>
                  {t('when.pickedAnswer', { answer: answer.label || t('empty.answer') })}
                </option>
              ))}
          </Select>
          <IconButton
            label={t('when.remove')}
            onClick={() => set({ meters, picked: picked.filter((other) => other !== id) })}
          >
            ✕
          </IconButton>
        </div>
      ))}
      <div className="flex flex-wrap gap-1">
        {freeMeter && meters.length < MAX_PARTS && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              set({ picked, meters: [...meters, { id: freeMeter.id, min: freeMeter.goal }] })
            }
          >
            {t('when.addMeter')}
          </Button>
        )}
        {freeAnswer && picked.length < MAX_PARTS && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => set({ meters, picked: [...picked, freeAnswer.id] })}
          >
            {t('when.addAnswer')}
          </Button>
        )}
      </div>
    </fieldset>
  )
}

function MeterRuleRow({
  rule,
  onChange,
  onRemove,
}: {
  rule: MeterRule
  onChange: (rule: MeterRule) => void
  onRemove: () => void
}) {
  const { story } = useStudioContext()
  const { t } = useTranslation('studio')
  const isMost = rule.max !== undefined
  const level = rule.max ?? rule.min ?? 0
  const make = (most: boolean, amount: number) =>
    onChange({ id: rule.id, ...(most ? { max: amount } : { min: amount }) })
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="min-w-0 flex-1 truncate text-label text-cream">
        {story.meters.find(({ id }) => id === rule.id)?.label || t('empty.name')}
      </span>
      <Select
        value={isMost ? 'max' : 'min'}
        aria-label={t('when.compare')}
        onChange={(event) => make(event.target.value === 'max', level)}
        className="w-auto!"
      >
        <option value="min">{t('when.atLeast')}</option>
        <option value="max">{t('when.atMost')}</option>
      </Select>
      <Select
        value={level}
        aria-label={t('when.level')}
        onChange={(event) => make(isMost, Number(event.target.value))}
        className="w-auto!"
      >
        {LEVELS.map((amount) => (
          <option key={amount} value={amount}>
            {toPercent(amount)}
          </option>
        ))}
      </Select>
      <IconButton label={t('when.remove')} onClick={onRemove}>
        ✕
      </IconButton>
    </div>
  )
}
