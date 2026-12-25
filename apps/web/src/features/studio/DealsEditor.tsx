import {
  type CreatedScene,
  ITEM_LIMITS,
  CREATED_STORY_LIMITS as LIMITS,
  type StoryDeal,
} from '@ep/contracts'
import { freeId, setDeals } from '@ep/contracts/story-edit'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { TextArea } from '../../ui/Field.tsx'
import { Slider } from '../../ui/Slider.tsx'
import { ConditionEditor } from './ConditionEditor.tsx'
import { kept } from './ItemFields.tsx'
import { ItemPicker } from './ItemPicker.tsx'
import { Labelled } from './Labelled.tsx'
import { useStudioContext } from './studioContext.ts'
import { Thumb } from './Thumb.tsx'

const FREE = ''
/** One step of a meter shows as five to creators and players. */
const PER_STEP = 5
const FIRST_PRICE = 2

/** What characters in this scene hand over, and what they want for it. */
export function DealsEditor({ scene }: { scene: CreatedScene }) {
  const { story, edit } = useStudioContext()
  const { t } = useTranslation('studio')
  const { id, deals = [] } = scene
  const put = (next: readonly StoryDeal[], field?: string) => edit(setDeals(id, next), field)
  const [first] = story.cast
  return (
    <section aria-label={t('deal.heading')} className="flex flex-col gap-3">
      <div>
        <h3 className="font-display text-label font-bold">{t('deal.heading')}</h3>
        <p className="text-small text-cream-dim">{t('deal.hint')}</p>
      </div>
      {deals.map((deal) => (
        <DealForm
          key={deal.id}
          deal={deal}
          onChange={(next, field) =>
            put(
              deals.map((other) => (other.id === deal.id ? next : other)),
              `${deal.id}-${field}`,
            )
          }
          onRemove={() => put(deals.filter((other) => other.id !== deal.id))}
        />
      ))}
      <Button
        size="sm"
        variant="secondary"
        disabled={deals.length >= ITEM_LIMITS.deals || !first}
        onClick={() => first && put([...deals, { id: freeId(story, 'deal'), who: first.id }])}
      >
        {t('deal.add')}
      </Button>
    </section>
  )
}

type Change = { [Key in keyof StoryDeal]?: StoryDeal[Key] | undefined }

function DealForm({
  deal,
  onChange,
  onRemove,
}: {
  deal: StoryDeal
  onChange: (deal: StoryDeal, field: string) => void
  onRemove: () => void
}) {
  const { story } = useStudioContext()
  const { t } = useTranslation('studio')
  const { who, wants, gives, price, byTalk, needs, reply } = deal
  const set = (change: Change, field: string) => onChange(kept(deal, change), field)
  return (
    <div className="flex flex-col gap-3 rounded-md border-2 border-cream/15 bg-ink-soft p-3">
      <Choice
        label={t('deal.who')}
        value={who}
        options={story.cast.map(({ id, name, portrait }) => ({
          value: id,
          label: name || t('empty.name'),
          picture: <Thumb id={portrait} />,
        }))}
        onPick={(next) => set({ who: next }, 'who')}
      />
      <ItemPicker
        only="items"
        label={t('deal.gives')}
        none={t('deal.givesNothing')}
        value={gives}
        onPick={(next) => set({ gives: next }, 'gives')}
      />
      <Choice
        label={t('deal.how')}
        value={byTalk ? 'talk' : 'tap'}
        options={[
          { value: 'tap', label: t('deal.byTap') },
          { value: 'talk', label: t('deal.byTalk') },
        ]}
        onPick={(next) => set({ byTalk: next === 'talk' ? true : undefined }, 'how')}
      />
      <ItemPicker
        label={t('deal.wants')}
        none={t('deal.wantsNothing')}
        value={wants}
        onPick={(next) => set({ wants: next }, 'wants')}
      />
      {story.meters.length > 0 && (
        <Choice
          label={t('deal.price')}
          value={price?.meter ?? FREE}
          options={[
            { value: FREE, label: t('deal.free') },
            ...story.meters.map(({ id, label }) => ({
              value: id,
              label: label || t('empty.name'),
            })),
          ]}
          onPick={(meter) =>
            set(
              {
                price: meter === FREE ? undefined : { meter, amount: price?.amount ?? FIRST_PRICE },
              },
              'price',
            )
          }
        />
      )}
      {price && (
        <Slider
          label={t('deal.amount')}
          min={1}
          max={20}
          value={price.amount}
          text={String(price.amount * PER_STEP)}
          onChange={(amount) => set({ price: { ...price, amount } }, 'amount')}
        />
      )}
      <Labelled label={t('deal.reply')}>
        <TextArea
          rows={1}
          value={reply?.say ?? ''}
          maxLength={LIMITS.say}
          placeholder={t('deal.replyHint')}
          onChange={({ target }) => {
            const say = target.value.replaceAll('\n', ' ')
            set({ reply: say ? { ...(reply ?? { who }), say } : undefined }, 'reply')
          }}
          className="field-sizing-content resize-none"
        />
      </Labelled>
      <ConditionEditor
        label={t('deal.needs')}
        value={needs}
        onChange={(next, field) => set({ needs: next }, field ?? 'needs')}
      />
      <Button size="sm" variant="ghost" onClick={onRemove}>
        {t('deal.remove')}
      </Button>
    </div>
  )
}
