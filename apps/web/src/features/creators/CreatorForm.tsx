import { assetUrl } from '@ep/assets'
import { CREATOR_LIMITS, CreatorProfile, type OwnCreator } from '@ep/contracts'
import { type FormEvent, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Input } from '../../ui/Field.tsx'
import { SaveRejected } from '../create/savedEpisodes.ts'
import { CHARACTERS, isDrawn, libraryKey } from '../studio/library.ts'
import { saveCreator } from './creatorsApi.ts'

type Known = NonNullable<OwnCreator>

/** A name, a face from the game and a greeting. Nothing is taken from the account. */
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
  const [name, setName] = useState(creator?.name ?? '')
  const [face, setFace] = useState(creator?.face ?? CHARACTERS[0] ?? '')
  const [greeting, setGreeting] = useState(creator?.greeting ?? t('creator.form.hello'))
  const [state, setState] = useState<'idle' | 'saving' | 'failed' | 'refused'>('idle')
  const profile = CreatorProfile.safeParse({
    name,
    face,
    greeting,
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
      <fieldset className="min-w-0">
        <legend className="font-display text-label font-bold">{t('creator.form.face')}</legend>
        <div className="mt-1 grid auto-cols-[4.5rem] grid-flow-col grid-rows-2 gap-2 overflow-x-auto rounded-md bg-ink p-2">
          {CHARACTERS.filter(isDrawn).map((id) => (
            <label
              key={id}
              title={nameOf(libraryKey(id) as never)}
              className="relative cursor-pointer rounded-md border-3 border-transparent bg-ink-soft hover:border-cream/40 has-checked:border-marquee has-focus-visible:outline-3 has-focus-visible:outline-cream"
            >
              <input
                type="radio"
                name="face"
                value={id}
                checked={face === id}
                aria-label={nameOf(libraryKey(id) as never)}
                onChange={() => setFace(id)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              <img
                src={assetUrl(id, 256)}
                alt=""
                loading="lazy"
                className="aspect-square w-full object-contain object-bottom"
              />
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor={helloId} className="flex flex-col gap-1 font-display text-label font-bold">
        {t('creator.form.greeting')}
        <Input
          id={helloId}
          value={greeting}
          maxLength={CREATOR_LIMITS.greeting}
          onChange={(event) => setGreeting(event.target.value)}
        />
      </label>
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
