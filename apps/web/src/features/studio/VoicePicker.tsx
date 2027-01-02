import { assetUrl } from '@ep/assets'
import { speakerVoiceName, type VoiceAccent, type VoiceAge, voiceName } from '@ep/contracts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type ClonedVoiceItem, fetchClonedVoices } from '../../lib/voiceClone.ts'
import { Button } from '../../ui/Button.tsx'
import { Input } from '../../ui/Field.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { CHARACTERS, isDrawn, libraryKey } from './library.ts'
import { useListen } from './useListen.ts'
import { CATALOG_ACCENTS, CATALOG_SPEAKERS, PORTRAIT_VOICES } from './voiceCatalog.ts'

interface VoicePickerProps {
  portrait: string
  value: string | undefined
  locale: 'th' | 'en'
  /** What every voice says, so that they can be compared. */
  sample: string
  onPick: (voice: string) => void
  onClose: () => void
}

type SourceFilter = 'all' | 'own' | 'characters' | VoiceAccent
type GenderFilter = 'all' | 'male' | 'female'

interface VoiceOption {
  id: string
  title: string
  kind: 'own' | 'speaker' | 'character'
  accent?: VoiceAccent
  gender?: 'male' | 'female'
  age?: VoiceAge
}

const pillClass = (active: boolean) =>
  `min-h-11 shrink-0 cursor-pointer rounded-pill border-2 px-3 py-1.5 font-display text-caption font-bold transition-colors focus-visible:outline-3 focus-visible:outline-cream ${
    active
      ? 'border-ink bg-marquee text-ink'
      : 'border-cream/25 bg-ink text-cream-dim hover:border-cream hover:text-cream'
  }`

/** Every voice there is: cloned voices, country/accent speakers, and game characters. A tap lets it speak. */
export function VoicePicker({
  portrait,
  value,
  locale,
  sample,
  onPick,
  onClose,
}: VoicePickerProps) {
  const { t } = useTranslation('studio')
  const { t: name } = useTranslation('library')
  const [search, setSearch] = useState('')
  const [source, setSource] = useState<SourceFilter>('all')
  const [gender, setGender] = useState<GenderFilter>('all')
  const [voice, setVoice] = useState(value)
  const own = useOwnVoices()
  const { heard, listen } = useListen()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])

  const allItems = useMemo<VoiceOption[]>(() => {
    const ownItems: VoiceOption[] = own.map(({ voiceId, name: title }) => ({
      id: voiceName(voiceId),
      title,
      kind: 'own',
    }))
    const speakerItems: VoiceOption[] = CATALOG_SPEAKERS.map((speaker) => ({
      id: speakerVoiceName(speaker.id),
      title: speaker.id,
      kind: 'speaker',
      accent: speaker.accent,
      gender: speaker.gender,
      age: speaker.age,
    }))
    const characterItems: VoiceOption[] = CHARACTERS.map((id) => {
      const meta = PORTRAIT_VOICES[id]
      const rawKey = libraryKey(id)
      const translated = name(rawKey as never) as string
      const humanTitle =
        translated === rawKey || translated.startsWith('character.')
          ? id
              .replace(/^cast\.[^.]+\./, '')
              .replace(/^(character|avatar)\./, '')
              .replace(/\.neutral$/, '')
              .replace(/[-_]+/g, ' ')
              .replace(/\b\w/g, (ch) => ch.toUpperCase())
          : translated
      return {
        id: id as string,
        title: humanTitle,
        kind: 'character',
        ...(meta ? { accent: meta.accent, gender: meta.gender } : {}),
      }
    })
    return [...ownItems, ...speakerItems, ...characterItems]
  }, [own, name])

  const wanted = search.trim().toLowerCase()
  const items = allItems.filter((item) => {
    if (source === 'own' && item.kind !== 'own') return false
    if (source === 'characters' && item.kind !== 'character') return false
    if (source !== 'all' && source !== 'own' && source !== 'characters') {
      if (item.kind !== 'speaker' || item.accent !== source) return false
    }
    if (gender !== 'all' && item.gender && item.gender !== gender) return false
    if (gender !== 'all' && !item.gender) return false
    if (!wanted) return true
    const accentText = item.accent ? t(`voice.accents.${item.accent}`).toLowerCase() : ''
    return item.title.toLowerCase().includes(wanted) || accentText.includes(wanted)
  })

  const choose = (id: string) => {
    setVoice(id)
    void listen(id, { locale, say: sample, who: { portrait, voice: id } })
  }

  return (
    <dialog
      ref={dialog}
      aria-label={t('voice.pick')}
      onClose={onClose}
      className="m-auto h-[92dvh] max-h-none w-[min(58rem,96vw)] max-w-none flex-col gap-3 rounded-card border-3 border-ink bg-ink-soft p-4 text-cream shadow-stage backdrop:bg-ink/80 open:flex"
    >
      <header className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-3">
        <h2 className="shrink-0 font-display text-title font-black italic max-sm:sr-only">
          {t('voice.pick')}
        </h2>
        <Input
          type="search"
          value={search}
          aria-label={t('pick.search')}
          placeholder={t('pick.search')}
          onChange={(event) => setSearch(event.target.value)}
        />
        <fieldset
          aria-label={t('voice.filterGender')}
          className="flex min-w-0 shrink-0 items-center gap-1.5"
        >
          {(['all', 'male', 'female'] as const).map((entry) => (
            <button
              key={entry}
              type="button"
              aria-pressed={gender === entry}
              onClick={() => setGender(entry)}
              className={pillClass(gender === entry)}
            >
              {t(`voice.gender.${entry}`)}
            </button>
          ))}
        </fieldset>
      </header>

      <fieldset
        aria-label={t('voice.filterAccent')}
        className="flex min-w-0 gap-1.5 overflow-x-auto pb-1"
      >
        <button
          type="button"
          aria-pressed={source === 'all'}
          onClick={() => setSource('all')}
          className={pillClass(source === 'all')}
        >
          {t('voice.tabs.all')}
        </button>
        {own.length > 0 && (
          <button
            type="button"
            aria-pressed={source === 'own'}
            onClick={() => setSource('own')}
            className={pillClass(source === 'own')}
          >
            {t('voice.tabs.own')}
          </button>
        )}
        <button
          type="button"
          aria-pressed={source === 'characters'}
          onClick={() => setSource('characters')}
          className={pillClass(source === 'characters')}
        >
          {t('voice.tabs.characters')}
        </button>
        {CATALOG_ACCENTS.map((accent) => (
          <button
            key={accent}
            type="button"
            aria-pressed={source === accent}
            onClick={() => setSource(accent)}
            className={pillClass(source === accent)}
          >
            {t(`voice.accents.${accent}`)}
          </button>
        ))}
      </fieldset>

      <p className="text-small text-cream-dim">
        {t('voice.pickHint')}{' '}
        <a
          href="/settings"
          target="_blank"
          rel="noreferrer"
          className="font-bold text-marquee underline focus-visible:outline-3 focus-visible:outline-cream"
        >
          {t('voice.clone')}
        </a>
      </p>

      <ul className="grid min-h-0 flex-1 grid-cols-2 content-start gap-2.5 overflow-y-auto p-1 sm:grid-cols-3 md:grid-cols-5">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              aria-pressed={item.id === voice}
              onClick={() => choose(item.id)}
              className="flex w-full cursor-pointer flex-col overflow-hidden rounded-md border-3 border-ink bg-ink text-left hover:border-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee"
            >
              <span className="relative flex aspect-square w-full flex-col items-center justify-center gap-1 bg-cream text-ink">
                {item.kind === 'character' && isDrawn(item.id) && (
                  <img
                    src={assetUrl(item.id, 256)}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover object-top"
                  />
                )}
                {item.kind === 'own' && <Sticker id="sticker.sparkles" size="lg" />}
                {item.kind === 'speaker' && (
                  <>
                    <span className="flex size-12 items-center justify-center rounded-pill border-2 border-ink bg-marquee font-display text-heading font-black text-ink">
                      {item.title.slice(0, 1)}
                    </span>
                    <span className="rounded-pill bg-ink px-2 py-0.5 font-display text-micro font-bold text-cream">
                      {item.gender && t(`voice.gender.${item.gender}`)}
                      {item.age ? ` · ${t(`voice.age.${item.age}`)}` : ''}
                    </span>
                  </>
                )}
                {heard?.key === item.id && (
                  <span
                    role="status"
                    className={`absolute inset-x-0 bottom-0 p-1 text-center font-display text-caption font-bold ${heard.status === 'failed' ? 'bg-onair text-cream' : 'bg-marquee text-ink'}`}
                  >
                    {t(`voice.${heard.status}`)}
                  </span>
                )}
              </span>
              <span className="flex flex-col px-2 py-1.5">
                <span className="truncate font-display text-caption font-bold text-cream">
                  {item.title}
                </span>
                {item.accent && (
                  <span className="truncate text-micro text-cream-dim">
                    {t(`voice.accents.${item.accent}`)}
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {items.length === 0 && <p className="py-10 text-center text-body">{t('pick.nothing')}</p>}
      <footer className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={() => dialog.current?.close()}>
          {t('close')}
        </Button>
        <Button
          size="sm"
          disabled={!voice || voice === value}
          onClick={() => {
            if (voice) onPick(voice)
            dialog.current?.close()
          }}
        >
          {t('voice.use')}
        </Button>
      </footer>
    </dialog>
  )
}

/** The voices they cloned that can speak already. */
export function useOwnVoices(): ClonedVoiceItem[] {
  const [voices, setVoices] = useState<ClonedVoiceItem[]>([])
  useEffect(() => {
    let isOpen = true
    fetchClonedVoices()
      .then((found) => {
        if (isOpen && !found.unauthorized)
          setVoices(found.voices.filter(({ status }) => status === 'ready'))
      })
      // The voices of the game are still there to choose from.
      .catch(() => undefined)
    return () => {
      isOpen = false
    }
  }, [])
  return voices
}
