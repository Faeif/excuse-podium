import { assetUrl } from '@ep/assets'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '../../ui/Field.tsx'
import { BACKDROPS, CHARACTERS, isDrawn, libraryKey } from './library.ts'

interface LibraryPickerProps {
  kind: 'backdrop' | 'character'
  value?: string
  onPick: (id: string, name: string) => void
  onClose: () => void
}

/** Every place or character there is, over the whole screen. */
export function LibraryPicker({ kind, value, onPick, onClose }: LibraryPickerProps) {
  const { t } = useTranslation('studio')
  const { t: name } = useTranslation('library')
  const [search, setSearch] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const items = (kind === 'backdrop' ? BACKDROPS : CHARACTERS)
    .map((id) => ({ id, name: name(libraryKey(id) as never) as string }))
    .filter((item) => item.name.toLowerCase().includes(search.trim().toLowerCase()))
  return (
    <dialog
      ref={dialog}
      aria-label={t(`pick.${kind}`)}
      onClose={onClose}
      className="m-auto h-[92dvh] max-h-none w-[min(64rem,96vw)] max-w-none flex-col gap-3 rounded-card border-3 border-ink bg-ink-soft p-4 text-cream shadow-stage backdrop:bg-ink/80 open:flex"
    >
      <header className="flex items-center gap-3">
        <h2 className="font-display text-title font-black italic max-sm:sr-only">
          {t(`pick.${kind}`)}
        </h2>
        <Input
          type="search"
          value={search}
          aria-label={t('pick.search')}
          placeholder={t('pick.search')}
          onChange={(event) => setSearch(event.target.value)}
        />
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          className="min-h-11 shrink-0 cursor-pointer rounded-pill border-2 border-cream/30 px-4 font-display text-label font-bold hover:border-marquee focus-visible:outline-3 focus-visible:outline-cream"
        >
          {t('close')}
        </button>
      </header>
      {items.length === 0 && <p className="py-10 text-center text-body">{t('pick.nothing')}</p>}
      <ul
        className={`grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-1 ${kind === 'backdrop' ? 'grid-cols-2 md:grid-cols-4' : 'grid-cols-3 md:grid-cols-6'}`}
      >
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              aria-pressed={item.id === value}
              onClick={() => {
                onPick(item.id, item.name)
                dialog.current?.close()
              }}
              className="group flex w-full cursor-pointer flex-col overflow-hidden rounded-md border-3 border-ink bg-ink text-left transition-[border-color,translate] duration-fast hover:-translate-y-0.5 hover:border-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee motion-reduce:transition-none"
            >
              {isDrawn(item.id) && (
                <img
                  src={assetUrl(item.id, 512)}
                  alt=""
                  loading="lazy"
                  className={
                    kind === 'backdrop'
                      ? 'aspect-video w-full object-cover'
                      : 'aspect-square w-full bg-cream object-cover object-top'
                  }
                />
              )}
              <span className="px-2 py-1.5 font-display text-caption font-bold">{item.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </dialog>
  )
}
