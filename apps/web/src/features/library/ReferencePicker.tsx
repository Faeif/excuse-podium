import { type OwnPicture, ownAsset, REFERENCE_LIMIT } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice, Tick } from '../../ui/Choice.tsx'
import { Input } from '../../ui/Field.tsx'
import { BACKDROPS, CHARACTERS } from '../studio/library.ts'
import { ImportDialog } from './ImportDialog.tsx'
import { pictureUrl, useReference } from './references.ts'

const SHELVES = ['own', 'characters', 'places'] as const
type Shelf = (typeof SHELVES)[number]

interface ReferencePickerProps {
  own: readonly OwnPicture[]
  chosen: readonly string[]
  onChange: (refs: string[]) => void
  /** Another picture is in the library now. */
  onBrought: () => void
  onDone: () => void
}

/** Up to four pictures to draw from: their own, the game's, or one from this device. */
export function ReferencePicker({
  own,
  chosen,
  onChange,
  onBrought,
  onDone,
}: ReferencePickerProps) {
  const { t } = useTranslation('studio')
  const look = useReference(own)
  const [shelf, setShelf] = useState<Shelf>(own.length > 0 ? 'own' : 'characters')
  const [search, setSearch] = useState('')
  const [isBringing, setIsBringing] = useState(false)
  const assets = {
    own: own.map(({ id, kind }) => ownAsset(id, kind) as string),
    characters: CHARACTERS as readonly string[],
    places: BACKDROPS as readonly string[],
  }[shelf]
  const shown = assets
    .flatMap((asset) => look(asset) ?? [])
    .filter(({ name }) => name.toLowerCase().includes(search.trim().toLowerCase()))
  const isFull = chosen.length >= REFERENCE_LIMIT
  const toggle = (asset: string) =>
    onChange(chosen.includes(asset) ? chosen.filter((it) => it !== asset) : [...chosen, asset])
  return (
    <section aria-label={t('refs.choose')} className="flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <Choice
          label={t('refs.from')}
          value={shelf}
          options={SHELVES.map((value) => ({ value, label: t(`refs.shelf.${value}`) }))}
          onPick={setShelf}
        />
        <Button variant="secondary" onClick={() => setIsBringing(true)}>
          {t('refs.bring')}
        </Button>
      </div>
      <Input
        type="search"
        value={search}
        aria-label={t('pick.search')}
        placeholder={t('pick.search')}
        onChange={(event) => setSearch(event.target.value)}
      />
      {shown.length === 0 && (
        <p className="py-8 text-center text-cream-dim">
          {t(shelf === 'own' && !search ? 'refs.noneOwn' : 'pick.nothing')}
        </p>
      )}
      <ul className="grid max-h-[46dvh] grid-cols-3 content-start gap-2 overflow-y-auto p-1 sm:grid-cols-5 lg:grid-cols-6">
        {shown.map(({ asset, name, kind }) => {
          const place = chosen.indexOf(asset) + 1
          return (
            <li key={asset}>
              <button
                type="button"
                aria-pressed={place > 0}
                disabled={isFull && place === 0}
                onClick={() => toggle(asset)}
                className="relative flex w-full cursor-pointer flex-col overflow-hidden rounded-md border-3 border-ink bg-ink text-left hover:border-cream focus-visible:outline-3 focus-visible:outline-cream disabled:cursor-default disabled:opacity-40 aria-pressed:border-marquee"
              >
                <img
                  src={pictureUrl(asset, 256)}
                  alt=""
                  loading="lazy"
                  className={`aspect-square w-full ${kind === 'place' ? 'object-cover' : 'bg-cream object-cover object-top'}`}
                />
                <span className="w-full truncate px-2 py-1 font-display text-caption font-bold">
                  {name}
                </span>
                {place > 0 && <Tick className="absolute top-1 right-1" />}
              </button>
            </li>
          )
        })}
      </ul>
      <Button size="lg" onClick={onDone}>
        {t('refs.done', { count: chosen.length, limit: REFERENCE_LIMIT })}
      </Button>
      {isBringing && (
        <ImportDialog
          kind={shelf === 'places' ? 'place' : 'character'}
          onClose={() => setIsBringing(false)}
          onSaved={(asset) => {
            onBrought()
            setShelf('own')
            if (!isFull) onChange([...chosen, asset])
          }}
        />
      )}
    </section>
  )
}
