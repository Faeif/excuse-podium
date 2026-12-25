import { assetUrl, THING_GROUPS, type ThingGroup, thingGroups } from '@ep/assets'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Choice } from '../../ui/Choice.tsx'
import { Input } from '../../ui/Field.tsx'
import { OwnPictures } from '../library/OwnPictures.tsx'
import { BACKDROPS, CHARACTERS, isDrawn, libraryKey, THINGS } from './library.ts'
import { useStudioContext } from './studioContext.ts'

interface LibraryPickerProps {
  kind: 'backdrop' | 'character' | 'thing'
  value?: string
  onPick: (id: string, name: string) => void
  onClose: () => void
}

const LISTS = { backdrop: BACKDROPS, character: CHARACTERS, thing: THINGS } as const
const LOOKS = {
  backdrop: { grid: 'grid-cols-2 md:grid-cols-4', picture: 'aspect-video object-cover' },
  character: {
    grid: 'grid-cols-3 md:grid-cols-6',
    picture: 'aspect-square bg-cream object-cover object-top',
  },
  thing: {
    grid: 'grid-cols-3 md:grid-cols-7',
    picture: 'aspect-square bg-ink-soft object-contain p-2',
  },
} as const

/** Every place, character or thing there is, over the whole screen. */
export function LibraryPicker({ kind, value, onPick, onClose }: LibraryPickerProps) {
  const { t } = useTranslation('studio')
  const { t: name } = useTranslation('library')
  const { library } = useStudioContext()
  const [search, setSearch] = useState('')
  const [shelf, setShelf] = useState<'game' | 'own'>(value?.startsWith('own.') ? 'own' : 'game')
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const [group, setGroup] = useState<ThingGroup | 'all'>('all')
  const isInGroup = (id: string) =>
    kind !== 'thing' || group === 'all' || id.replace('prop.', '') in thingGroups[group]
  const items = LISTS[kind]
    .filter(isInGroup)
    .map((id) => ({ id, name: name(libraryKey(id) as never) as string }))
    .filter((item) => item.name.toLowerCase().includes(search.trim().toLowerCase()))
  // The browser says a dialog has closed a moment later, which would close one opened by then.
  const close = () => {
    dialog.current?.close()
    flushSync(onClose)
  }
  const pick = (id: string, title: string) => {
    onPick(id, title)
    close()
  }
  return (
    <dialog
      ref={dialog}
      aria-label={t(`pick.${kind}`)}
      // React also tells this one when a dialog inside it closes.
      onClose={({ target }) => target === dialog.current && onClose()}
      className="m-auto h-[92dvh] max-h-none w-[min(64rem,96vw)] max-w-none flex-col gap-3 rounded-card border-3 border-ink bg-ink-soft p-4 text-cream shadow-stage backdrop:bg-ink/80 open:flex"
    >
      <header className="flex items-center gap-3">
        <h2 className="shrink-0 font-display text-title font-black italic max-sm:sr-only">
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
          onClick={close}
          className="min-h-11 shrink-0 cursor-pointer rounded-pill border-2 border-cream/30 px-4 font-display text-label font-bold hover:border-marquee focus-visible:outline-3 focus-visible:outline-cream"
        >
          {t('close')}
        </button>
      </header>
      <div className="flex gap-1 self-start rounded-md bg-ink p-1">
        {(['game', 'own'] as const).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={shelf === name}
            onClick={() => setShelf(name)}
            className="min-h-11 cursor-pointer rounded-sm px-4 font-display text-label font-bold text-cream-dim hover:text-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:bg-marquee aria-pressed:text-ink"
          >
            {t(`pick.shelf.${name}`)}
          </button>
        ))}
      </div>
      {shelf === 'own' && (
        <OwnPictures
          kind={kind === 'backdrop' ? 'place' : 'character'}
          library={library}
          search={search.trim()}
          value={value}
          onPick={pick}
        />
      )}
      {shelf === 'game' && kind === 'thing' && (
        <Choice
          label={t('pick.group')}
          value={group}
          options={[
            { value: 'all' as const, label: t('pick.all') },
            ...THING_GROUPS.map((value) => ({ value, label: t(`pick.groups.${value}`) })),
          ]}
          onPick={setGroup}
        />
      )}
      {shelf === 'game' && items.length === 0 && (
        <p className="py-10 text-center text-body">{t('pick.nothing')}</p>
      )}
      {shelf === 'game' && (
        <ul
          className={`grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-1 ${LOOKS[kind].grid}`}
        >
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                aria-pressed={item.id === value}
                onClick={() => pick(item.id, item.name)}
                className="group flex w-full cursor-pointer flex-col overflow-hidden rounded-md border-3 border-ink bg-ink text-left transition-[border-color,translate] duration-fast hover:-translate-y-0.5 hover:border-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee motion-reduce:transition-none"
              >
                {isDrawn(item.id) && (
                  <img
                    src={assetUrl(item.id, 512)}
                    alt=""
                    loading="lazy"
                    className={`w-full ${LOOKS[kind].picture}`}
                  />
                )}
                <span className="px-2 py-1.5 font-display text-caption font-bold">{item.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </dialog>
  )
}
