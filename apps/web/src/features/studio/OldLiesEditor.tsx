import { OLD_LIE_LIMITS, OLD_LIE_WAYS, type OldLie } from '@ep/contracts'
import { freeId } from '@ep/contracts/story-edit'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Input } from '../../ui/Field.tsx'
import { Labelled } from './Labelled.tsx'
import { useStudioContext } from './studioContext.ts'

const IDEAS = Array.from({ length: OLD_LIE_LIMITS.ideas }, (_, index) => index)

/** What characters ask the player before the story begins. */
export function OldLiesEditor() {
  const { story, edit } = useStudioContext()
  const { t } = useTranslation('studio')
  const { oldLies = [], cast } = story
  const put = (lies: OldLie[], field?: string) =>
    edit((current) => ({ ...current, oldLies: lies }), field)
  const change = (lie: OldLie, field: string) =>
    put(
      oldLies.map((other) => (other.id === lie.id ? lie : other)),
      `${lie.id}-${field}`,
    )
  const [first] = cast
  return (
    <section aria-label={t('lies.heading')} className="flex flex-col gap-3">
      <div>
        <h3 className="font-display text-label font-bold">{t('lies.heading')}</h3>
        <p className="text-small text-cream-dim">{t('lies.hint')}</p>
      </div>
      {oldLies.map((lie) => (
        <fieldset
          key={lie.id}
          className="flex min-w-0 flex-col gap-3 rounded-card border-2 border-cream/15 p-3"
        >
          <legend className="sr-only">{lie.ask || t('lies.ask')}</legend>
          <Choice
            label={t('lies.who')}
            value={lie.who}
            options={cast.map(({ id, name }) => ({ value: id, label: name || id }))}
            onPick={(who) => change({ ...lie, who }, 'who')}
          />
          <Labelled label={t('lies.ask')}>
            <Input
              value={lie.ask}
              maxLength={OLD_LIE_LIMITS.ask}
              placeholder={t('lies.askExample')}
              onChange={({ target }) => change({ ...lie, ask: target.value }, 'ask')}
            />
          </Labelled>
          {IDEAS.map((index) => (
            <Labelled key={index} label={t('lies.idea', { n: index + 1 })}>
              <Input
                value={lie.ideas[index] ?? ''}
                maxLength={OLD_LIE_LIMITS.said}
                onChange={({ target }) => {
                  const ideas = IDEAS.map((at) =>
                    at === index ? target.value : (lie.ideas[at] ?? ''),
                  )
                  change({ ...lie, ideas }, `idea-${index}`)
                }}
              />
            </Labelled>
          ))}
          <Choice
            label={t('lies.by')}
            value={lie.by}
            options={OLD_LIE_WAYS.map((way) => ({ value: way, label: t(`lies.ways.${way}`) }))}
            onPick={(by) => change({ ...lie, by }, 'by')}
          />
          <Button
            size="sm"
            variant="ghost"
            onClick={() => put(oldLies.filter(({ id }) => id !== lie.id))}
          >
            {t('lies.remove')}
          </Button>
        </fieldset>
      ))}
      <Button
        size="sm"
        variant="secondary"
        disabled={!first || oldLies.length >= OLD_LIE_LIMITS.inStory}
        onClick={() =>
          first &&
          put([
            ...oldLies,
            { id: freeId(story, 'lie'), who: first.id, ask: '', ideas: [''], by: 'phone' },
          ])
        }
      >
        {t('lies.add')}
      </Button>
    </section>
  )
}
