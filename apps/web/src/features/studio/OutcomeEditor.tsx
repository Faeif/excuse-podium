import { FINISH, CREATED_STORY_LIMITS as LIMITS, type StoryOutcome } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Select, TextArea } from '../../ui/Field.tsx'
import { Choice, Labelled } from './Labelled.tsx'
import { LineHead } from './LinesEditor.tsx'
import { addSceneAfter, freeId } from './storyEdit.ts'
import { useStudioContext } from './studioContext.ts'

const SWINGS = [
  { value: 'way-down', amount: -3 },
  { value: 'down', amount: -1 },
  { value: 'same', amount: 0 },
  { value: 'up', amount: 1 },
  { value: 'way-up', amount: 3 },
] as const
type Swing = (typeof SWINGS)[number]['value']

/** Copied stories use amounts in between, which show as the closest word until they are changed. */
export function swingOf(amount: number): Swing {
  if (amount === 0) return 'same'
  if (amount > 0) return amount > 1 ? 'way-up' : 'up'
  return amount < -1 ? 'way-down' : 'down'
}

interface OutcomeEditorProps<T extends StoryOutcome> {
  scene: string
  outcome: T
  field: string
  onChange: (outcome: T, field?: string) => void
}

/** What an answer does: how the meters move, what somebody says back, and where it leads. */
export function OutcomeEditor<T extends StoryOutcome>({
  scene,
  outcome,
  field,
  onChange,
}: OutcomeEditorProps<T>) {
  const { story } = useStudioContext()
  const { t } = useTranslation('studio')
  const { change = {}, reply } = outcome
  const setReply = (next: typeof reply, name?: string) => {
    const { reply: _, ...rest } = outcome
    onChange({ ...rest, ...(next?.say && { reply: next }) } as T, name)
  }
  return (
    <div className="flex flex-col gap-3">
      {story.meters.map(({ id, label }) => (
        <Choice
          key={id}
          label={label || t('empty.name')}
          value={swingOf(change[id] ?? 0)}
          options={SWINGS.map(({ value }) => ({ value, text: t(`swing.${value}`) }))}
          onPick={(value) => {
            const amount = SWINGS.find((swing) => swing.value === value)?.amount ?? 0
            onChange({ ...outcome, change: { ...change, [id]: amount } })
          }}
        />
      ))}
      <div className="flex flex-col gap-1">
        <span className="font-display text-caption font-bold text-cream-dim">
          {t('outcome.reply')}
        </span>
        {reply && (
          <LineHead
            line={reply}
            label={t('outcome.replyWho')}
            onChange={(line) => setReply(line)}
          />
        )}
        <TextArea
          rows={1}
          value={reply?.say ?? ''}
          maxLength={LIMITS.say}
          aria-label={t('outcome.reply')}
          placeholder={t('outcome.replyHint')}
          onChange={(event) =>
            setReply(
              {
                ...(reply ?? { who: story.cast[0]?.id }),
                say: event.target.value.replaceAll('\n', ' '),
              },
              `${field}-reply`,
            )
          }
          className="field-sizing-content resize-none"
        />
      </div>
      <NextPicker
        scene={scene}
        value={outcome.next}
        onPick={(next) => onChange({ ...outcome, next })}
      />
    </div>
  )
}

const NEW_SCENE = 'new'

/** Where the story goes, with a way to start a new scene right here. */
export function NextPicker({
  scene,
  value,
  onPick,
}: {
  scene: string
  value: string
  onPick: (next: string) => void
}) {
  const { story, edit } = useStudioContext()
  const { t } = useTranslation('studio')
  const isFull = story.scenes.length >= LIMITS.scenes
  return (
    <Labelled label={t('outcome.next')}>
      <Select
        value={value}
        onChange={(event) => {
          if (event.target.value !== NEW_SCENE) return onPick(event.target.value)
          const id = freeId(story, 'scene')
          edit(addSceneAfter(scene, id, '', false))
          onPick(id)
        }}
      >
        <option value={FINISH}>{t('outcome.finish')}</option>
        {story.scenes.map(({ id, name }, index) => (
          <option key={id} value={id}>
            {`${index + 1}. ${name || t('map.scene', { number: index + 1 })}`}
          </option>
        ))}
        {!isFull && <option value={NEW_SCENE}>{t('outcome.newScene')}</option>}
      </Select>
    </Labelled>
  )
}
