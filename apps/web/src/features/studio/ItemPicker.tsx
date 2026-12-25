import { type CreatedStory, canTake, thingsIn } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { ItemPicture } from '../../stage/ThingPicture.tsx'
import { Picker } from '../../ui/Picker.tsx'
import { useStudioContext } from './studioContext.ts'

const NONE = ''

/** Everything a player can come to own: what lies around, and what is handed over. */
export const ownableIn = (story: CreatedStory) => [
  ...thingsIn(story).filter(canTake),
  ...(story.items ?? []),
]

/** Chooses one thing a player can own, by its picture. */
export function ItemPicker({
  label,
  none,
  value,
  only,
  onPick,
}: {
  label: string
  /** What it means to choose nothing. */
  none: string
  value: string | undefined
  /** Only what lies nowhere, for something that is hidden or handed over. */
  only?: 'items'
  onPick: (id: string | undefined) => void
}) {
  const { story } = useStudioContext()
  const { t } = useTranslation('studio')
  const list = only ? (story.items ?? []) : ownableIn(story)
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span aria-hidden="true" className="font-display text-caption font-bold text-cream-dim">
        {label}
      </span>
      <Picker
        label={label}
        value={value ?? NONE}
        options={[
          { value: NONE, label: none },
          ...list.map(({ id, name, asset }) => ({
            value: id,
            label: name || t('empty.name'),
            picture: <ItemPicture asset={asset} className="h-8 w-10 shrink-0" />,
          })),
        ]}
        onPick={(id) => onPick(id === NONE ? undefined : id)}
      />
    </div>
  )
}
