import { isOpen, optionsOf, type StoryCondition } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Picker } from '../../ui/Picker.tsx'
import { Slider } from '../../ui/Slider.tsx'
import { ownableIn } from './ItemPicker.tsx'
import { IconButton } from './LinesEditor.tsx'
import { useStudioContext } from './studioContext.ts'

const MAX_PARTS = 3
/** Creators and players see meters from 0 to 100. */
export const toPercent = (level: number) => 50 + level * 5

type MeterRule = StoryCondition['meters'][number]

interface ConditionEditorProps {
  label: string
  value: StoryCondition | undefined
  /** An answer cannot depend on itself. */
  except?: string
  /** Changes with the same `field` in a row are undone together. */
  onChange: (value: StoryCondition | undefined, field?: string) => void
}

/** "When this meter reaches 70, and they picked that answer", built by tapping. */
export function ConditionEditor({ label, value, except, onChange }: ConditionEditorProps) {
  const { story } = useStudioContext()
  const { t } = useTranslation('studio')
  const { meters, picked, found = [] } = value ?? { meters: [], picked: [] }
  const set = (change: Partial<StoryCondition>, field?: string) => {
    const { found: things, ...rest } = { meters, picked, found, ...change }
    const next = { ...rest, ...(things.length > 0 && { found: things }) }
    onChange(isOpen(next) ? undefined : next, field)
  }
  const things = ownableIn(story)
  const freeThing = things.find(({ id }) => !found.includes(id))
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
            set(
              { meters: meters.map((other, i) => (i === index ? next : other)) },
              `when-${rule.id}`,
            )
          }
          onRemove={() => set({ meters: meters.filter((other) => other !== rule) })}
        />
      ))}
      {picked.map((id) => (
        <div key={id} className="flex items-center gap-1">
          <Picker
            label={t('when.picked')}
            value={id}
            options={answers
              .filter((answer) => answer.id === id || !picked.includes(answer.id))
              .map((answer) => ({
                value: answer.id,
                label: t('when.pickedAnswer', { answer: answer.label || t('empty.answer') }),
              }))}
            onPick={(next) => set({ picked: picked.map((other) => (other === id ? next : other)) })}
          />
          <IconButton
            label={t('when.remove')}
            onClick={() => set({ picked: picked.filter((other) => other !== id) })}
          >
            ✕
          </IconButton>
        </div>
      ))}
      {found.map((id) => (
        <div key={id} className="flex items-center gap-1">
          <Picker
            label={t('when.found')}
            value={id}
            options={things
              .filter((thing) => thing.id === id || !found.includes(thing.id))
              .map(({ id: value, name }) => ({
                value,
                label: t('when.foundThing', { name: name || t('empty.name') }),
              }))}
            onPick={(next) => set({ found: found.map((other) => (other === id ? next : other)) })}
          />
          <IconButton
            label={t('when.remove')}
            onClick={() => set({ found: found.filter((other) => other !== id) })}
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
            onClick={() => set({ meters: [...meters, { id: freeMeter.id, min: freeMeter.goal }] })}
          >
            {t('when.addMeter')}
          </Button>
        )}
        {freeAnswer && picked.length < MAX_PARTS && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => set({ picked: [...picked, freeAnswer.id] })}
          >
            {t('when.addAnswer')}
          </Button>
        )}
        {freeThing && found.length < MAX_PARTS && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => set({ found: [...found, freeThing.id] })}
          >
            {t('when.addThing')}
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
  const name = story.meters.find(({ id }) => id === rule.id)?.label || t('empty.name')
  const isMost = rule.max !== undefined
  const level = rule.max ?? rule.min ?? 0
  const make = (most: boolean, amount: number) =>
    onChange({ id: rule.id, ...(most ? { max: amount } : { min: amount }) })
  return (
    <div className="flex flex-col gap-2 rounded-md border-2 border-cream/15 p-2">
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <Choice
            label={name}
            value={isMost ? 'max' : 'min'}
            options={[
              { value: 'min', label: t('when.atLeast') },
              { value: 'max', label: t('when.atMost') },
            ]}
            onPick={(next) => make(next === 'max', level)}
          />
        </div>
        <IconButton label={t('when.remove')} onClick={onRemove}>
          ✕
        </IconButton>
      </div>
      <Slider
        label={t('when.level')}
        min={-10}
        max={10}
        value={level}
        text={String(toPercent(level))}
        lit={isMost ? 'below' : 'above'}
        onChange={(amount) => make(isMost, amount)}
      />
    </div>
  )
}
