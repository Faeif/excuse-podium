import { assetUrl } from '@ep/assets'
import {
  CREATOR_FRAMES,
  CREATOR_LIMITS,
  type CreatorFrame,
  CreatorProfile,
  type OwnCreator,
} from '@ep/contracts'
import { type FormEvent, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Input } from '../../ui/Field.tsx'
import { SaveRejected } from '../create/savedEpisodes.ts'
import { BACKDROPS, CHARACTERS, isDrawn, libraryKey } from '../studio/library.ts'
import { CreatorFace } from './CreatorFace.tsx'
import { saveCreator } from './creatorsApi.ts'

type Known = NonNullable<OwnCreator>

/** A name, a face and a place from the game, and a few words. Nothing is taken from the account. */
export function CreatorForm({
  creator,
  onSaved,
}: {
  creator: Known | null
  onSaved: (creator: Known) => void
}) {
  const { t } = useTranslation('create')
  const { t: nameOf } = useTranslation('library')
  const nameId = useId()
  const helloId = useId()
  const aboutId = useId()
  const [name, setName] = useState(creator?.name ?? '')
  const [face, setFace] = useState(creator?.face ?? CHARACTERS[0] ?? '')
  const [about, setAbout] = useState(creator?.about ?? '')
  const [home, setHome] = useState(creator?.home ?? null)
  const [frame, setFrame] = useState<CreatorFrame>(creator?.frame ?? 'marquee')
  const [greeting, setGreeting] = useState(creator?.greeting ?? t('creator.form.hello'))
  const [state, setState] = useState<'idle' | 'saving' | 'failed' | 'refused'>('idle')
  const profile = CreatorProfile.safeParse({
    name,
    face,
    greeting,
    about,
    home,
    frame,
    pinned: creator?.pinned ?? null,
  })
  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!profile.success) return
    setState('saving')
    try {
      const saved = await saveCreator(profile.data)
      setState('idle')
      if (saved) onSaved(saved)
    } catch (error) {
      setState(error instanceof SaveRejected && error.status === 422 ? 'refused' : 'failed')
    }
  }
  return (
    <form onSubmit={(event) => void save(event)} className="flex w-full flex-col gap-3">
      <label htmlFor={nameId} className="flex flex-col gap-1 font-display text-label font-bold">
        {t('creator.form.name')}
        <Input
          id={nameId}
          value={name}
          maxLength={CREATOR_LIMITS.name}
          placeholder={t('creator.form.namePlaceholder')}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <PictureStrip
        legend={t('creator.form.face')}
        name="face"
        value={face}
        options={CHARACTERS.map((id) => ({ id, label: nameOf(libraryKey(id) as never) }))}
        onPick={setFace}
      />
      <label htmlFor={helloId} className="flex flex-col gap-1 font-display text-label font-bold">
        {t('creator.form.greeting')}
        <Input
          id={helloId}
          value={greeting}
          maxLength={CREATOR_LIMITS.greeting}
          onChange={(event) => setGreeting(event.target.value)}
        />
      </label>
      <label htmlFor={aboutId} className="flex flex-col gap-1 font-display text-label font-bold">
        {t('creator.form.about')}
        <Input
          id={aboutId}
          value={about}
          maxLength={CREATOR_LIMITS.about}
          placeholder={t('creator.form.aboutPlaceholder')}
          onChange={(event) => setAbout(event.target.value)}
        />
      </label>
      <Choice
        label={t('creator.form.frame')}
        value={frame}
        options={CREATOR_FRAMES.map((value) => ({
          value,
          label: t(`creator.form.frames.${value}`),
          picture: <CreatorFace face={face} frame={value} className="size-7" />,
        }))}
        onPick={setFrame}
      />
      <PictureStrip
        legend={t('creator.form.home')}
        name="home"
        value={home ?? ''}
        isPlace
        options={[
          { id: '', label: t('creator.form.homeOfStory') },
          ...BACKDROPS.map((id) => ({ id, label: nameOf(libraryKey(id) as never) })),
        ]}
        onPick={(id) => setHome(id || null)}
      />
      {(state === 'failed' || state === 'refused') && (
        <p role="alert" className="text-label font-bold text-onair">
          {t(`creator.form.${state}`)}
        </p>
      )}
      <Button type="submit" disabled={!profile.success || state === 'saving'}>
        {t(state === 'saving' ? 'creator.form.saving' : 'creator.form.save')}
      </Button>
    </form>
  )
}

interface PictureStripProps {
  legend: string
  name: string
  value: string
  options: readonly { id: string; label: string }[]
  isPlace?: boolean
  onPick: (id: string) => void
}

/** Two rows of pictures from the game, of which one is chosen. */
function PictureStrip({ legend, name, value, options, isPlace, onPick }: PictureStripProps) {
  return (
    <fieldset className="min-w-0">
      <legend className="font-display text-label font-bold">{legend}</legend>
      <div
        className={`mt-1 grid grid-flow-col grid-rows-2 gap-2 overflow-x-auto rounded-md bg-ink p-2 ${isPlace ? 'auto-cols-[7rem]' : 'auto-cols-[4.5rem]'}`}
      >
        {options.map(({ id, label }) => (
          <label
            key={id}
            title={label}
            className="relative flex cursor-pointer items-center justify-center overflow-hidden rounded-md border-3 border-transparent bg-ink-soft hover:border-cream/40 has-checked:border-marquee has-focus-visible:outline-3 has-focus-visible:outline-cream"
          >
            <input
              type="radio"
              name={name}
              value={id}
              checked={value === id}
              aria-label={label}
              onChange={() => onPick(id)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {isDrawn(id) ? (
              <img
                src={assetUrl(id, 256)}
                alt=""
                loading="lazy"
                className={
                  isPlace
                    ? 'aspect-video w-full object-cover'
                    : 'aspect-square w-full object-contain object-bottom'
                }
              />
            ) : (
              <span className="p-1 text-center text-caption text-balance text-cream-dim">
                {label}
              </span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
