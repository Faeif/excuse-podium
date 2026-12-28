import { type CreatedScene, ITEM_LIMITS } from '@ep/contracts'
import { setMap } from '@ep/contracts/story-edit'
import { useTranslation } from 'react-i18next'
import { Choice } from '../../ui/Choice.tsx'
import { ConditionEditor } from './ConditionEditor.tsx'
import { kept } from './ItemFields.tsx'
import { useStudioContext } from './studioContext.ts'

/** Whether players walk in and out of this scene as they like, or stay until it lets them go. */
export function WalkEditor({ scene: { id } }: { scene: CreatedScene }) {
  const { story, edit } = useStudioContext()
  const { t } = useTranslation('studio')
  const { map = [] } = story
  const place = map.find(({ scene }) => scene === id)
  const isFull = !place && map.length >= ITEM_LIMITS.map
  return (
    <section aria-label={t('walk.heading')} className="flex flex-col gap-3">
      <Choice
        label={t('walk.heading')}
        value={place ? 'free' : 'held'}
        options={[
          { value: 'held', label: t('walk.held') },
          ...(isFull ? [] : [{ value: 'free' as const, label: t('walk.free') }]),
        ]}
        onPick={(next) =>
          edit(
            setMap(next === 'free' ? [...map, { scene: id }] : map.filter((one) => one !== place)),
          )
        }
      />
      <p className="text-small text-cream-dim">
        {t(place && map.length === 1 ? 'walk.alone' : isFull ? 'walk.full' : 'walk.hint')}
      </p>
      {place && (
        <ConditionEditor
          label={t('walk.needs')}
          value={place.needs}
          onChange={(needs, field) =>
            edit(
              setMap(map.map((one) => (one === place ? kept(one, { needs }) : one))),
              field && `walk-${id}-${field}`,
            )
          }
        />
      )}
    </section>
  )
}
