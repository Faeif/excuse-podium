import { useTranslation } from 'react-i18next'

interface OwnListProps<T extends { id: string; name: string }> {
  label: string
  items: readonly T[]
  /** The story has no room for another one. */
  isFull?: boolean
  onPick: (item: T) => void
  onRemove: (id: string) => void
}

/** Things somebody kept in their library: one tap uses one, the cross forgets it. */
export function OwnList<T extends { id: string; name: string }>({
  label,
  items,
  isFull = false,
  onPick,
  onRemove,
}: OwnListProps<T>) {
  const { t } = useTranslation('studio')
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 font-display text-caption font-bold text-cream-dim">{label}</legend>
      <ul className="flex flex-wrap gap-1.5">
        {items.map((own) => (
          <li key={own.id} className="flex max-w-full rounded-md bg-ink-soft">
            <button
              type="button"
              disabled={isFull}
              onClick={() => onPick(own)}
              className="min-h-11 min-w-0 cursor-pointer truncate rounded-l-md bg-cream px-3 font-display text-label font-black text-ink hover:bg-marquee focus-visible:outline-3 focus-visible:outline-cream disabled:pointer-events-none disabled:opacity-35"
            >
              {own.name}
            </button>
            <button
              type="button"
              aria-label={t('own.removeNamed', { name: own.name })}
              onClick={() => onRemove(own.id)}
              className="size-11 shrink-0 cursor-pointer rounded-r-md text-cream-dim hover:text-cream focus-visible:outline-3 focus-visible:outline-cream"
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
    </fieldset>
  )
}
