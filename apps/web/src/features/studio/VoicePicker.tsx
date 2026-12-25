import { assetUrl } from '@ep/assets'
import { voiceName } from '@ep/contracts'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type ClonedVoiceItem, fetchClonedVoices } from '../../lib/voiceClone.ts'
import { Button } from '../../ui/Button.tsx'
import { Input } from '../../ui/Field.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { CHARACTERS, isDrawn, libraryKey } from './library.ts'
import { useListen } from './useListen.ts'

interface VoicePickerProps {
  portrait: string
  value: string | undefined
  locale: 'th' | 'en'
  /** What every voice says, so that they can be compared. */
  sample: string
  onPick: (voice: string) => void
  onClose: () => void
}

/** Every voice there is, by whom it belongs to. A tap lets it speak. */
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
  const [voice, setVoice] = useState(value)
  const own = useOwnVoices()
  const { heard, listen } = useListen()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const wanted = search.trim().toLowerCase()
  const items = [
    ...own.map(({ voiceId, name: title }) => ({ id: voiceName(voiceId), title, isOwn: true })),
    ...CHARACTERS.map((id) => ({
      id: id as string,
      title: name(libraryKey(id) as never) as string,
      isOwn: false,
    })),
  ].filter(({ title }) => title.toLowerCase().includes(wanted))
  const choose = (id: string) => {
    setVoice(id)
    void listen(id, { locale, say: sample, who: { portrait, voice: id } })
  }
  return (
    <dialog
      ref={dialog}
      aria-label={t('voice.pick')}
      onClose={onClose}
      className="m-auto h-[92dvh] max-h-none w-[min(56rem,96vw)] max-w-none flex-col gap-3 rounded-card border-3 border-ink bg-ink-soft p-4 text-cream shadow-stage backdrop:bg-ink/80 open:flex"
    >
      <header className="flex items-center gap-3">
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
      </header>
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
      <ul className="grid min-h-0 flex-1 grid-cols-3 content-start gap-3 overflow-y-auto p-1 md:grid-cols-6">
        {items.map(({ id, title, isOwn }) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={id === voice}
              onClick={() => choose(id)}
              className="flex w-full cursor-pointer flex-col overflow-hidden rounded-md border-3 border-ink bg-ink text-left hover:border-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee"
            >
              <span className="relative flex aspect-square w-full items-center justify-center bg-cream">
                {isDrawn(id) && (
                  <img
                    src={assetUrl(id, 256)}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover object-top"
                  />
                )}
                {isOwn && <Sticker id="sticker.sparkles" size="lg" />}
                {heard?.key === id && (
                  <span
                    role="status"
                    className={`absolute inset-x-0 bottom-0 p-1 text-center font-display text-caption font-bold ${heard.status === 'failed' ? 'bg-onair text-cream' : 'bg-marquee text-ink'}`}
                  >
                    {t(`voice.${heard.status}`)}
                  </span>
                )}
              </span>
              <span className="px-2 py-1.5 font-display text-caption font-bold">{title}</span>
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
