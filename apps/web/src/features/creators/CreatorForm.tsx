import { assetUrl } from '@ep/assets'
import {
  CREATOR_FRAMES,
  CREATOR_LIMITS,
  type CreatorFrame,
  CreatorProfile,
  type OwnCreator,
} from '@ep/contracts'
import { type FormEvent, useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { IconDice } from '../../ui/ExploreIcons.tsx'
import { Input } from '../../ui/Field.tsx'
import { SaveRejected } from '../create/savedEpisodes.ts'
import { checkHandle, uploadSocialImage } from '../social/socialApi.ts'
import { BACKDROPS, CHARACTERS, isDrawn, libraryKey } from '../studio/library.ts'
import { CreatorFace } from './CreatorFace.tsx'
import { saveCreator } from './creatorsApi.ts'

type Known = NonNullable<OwnCreator>

/** A name, unique @handle, custom or game avatar/banner, and a few words. */
export function CreatorForm({
  creator,
  onSaved,
}: {
  creator: Known | null
  onSaved: (creator: Known) => void
}) {
  const { t } = useTranslation('create')
  const { t: tc } = useTranslation()
  const { t: nameOf } = useTranslation('library')
  const nameId = useId()
  const handleId = useId()
  const helloId = useId()
  const aboutId = useId()
  const [name, setName] = useState(creator?.name ?? '')
  const [handle, setHandle] = useState(creator?.handle ?? '')
  const [handleCheck, setHandleCheck] = useState<{
    status: 'idle' | 'checking' | 'ok' | 'taken' | 'reserved' | 'invalid'
    suggestion?: string
  }>({ status: 'idle' })
  const [face, setFace] = useState(creator?.face ?? CHARACTERS[0] ?? '')
  const [avatarAssetId, setAvatarAssetId] = useState<string | null>(creator?.avatarAssetId ?? null)
  const [bannerAssetId, setBannerAssetId] = useState<string | null>(creator?.bannerAssetId ?? null)
  const [uploadingMedia, setUploadingMedia] = useState<'avatar' | 'banner' | null>(null)
  const [about, setAbout] = useState(creator?.about ?? '')
  const [home, setHome] = useState(creator?.home ?? null)
  const [frame, setFrame] = useState<CreatorFrame>(creator?.frame ?? 'marquee')
  const [greeting, setGreeting] = useState(creator?.greeting ?? t('creator.form.hello'))
  const [state, setState] = useState<'idle' | 'saving' | 'failed' | 'refused' | 'taken'>('idle')

  const cleanHandle = handle.trim().toLowerCase()
  useEffect(() => {
    if (!cleanHandle || cleanHandle === (creator?.handle ?? '').toLowerCase()) {
      setHandleCheck({ status: 'idle' })
      return
    }
    setHandleCheck({ status: 'checking' })
    const timer = window.setTimeout(() => {
      checkHandle(cleanHandle)
        .then((res) => {
          setHandleCheck({
            status: res.available ? 'ok' : (res.reason ?? 'taken'),
            ...(res.suggestion ? { suggestion: res.suggestion } : {}),
          })
        })
        .catch(() => setHandleCheck({ status: 'idle' }))
    }, 350)
    return () => window.clearTimeout(timer)
  }, [cleanHandle, creator?.handle])

  const profile = CreatorProfile.safeParse({
    name,
    handle: cleanHandle || null,
    face,
    avatarAssetId,
    bannerAssetId,
    greeting,
    about,
    home,
    frame,
    pinned: creator?.pinned ?? null,
  })

  const rollRandomAvatar = () => {
    const pickChar = CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)]
    const pickFrame = CREATOR_FRAMES[Math.floor(Math.random() * CREATOR_FRAMES.length)]
    const pickHome = BACKDROPS[Math.floor(Math.random() * BACKDROPS.length)]
    if (pickChar) setFace(pickChar)
    if (pickFrame) setFrame(pickFrame)
    if (pickHome) setHome(pickHome)
    setAvatarAssetId(null)
  }

  const onUpload = async (file: File | undefined, kind: 'avatar' | 'banner') => {
    if (!file) return
    setUploadingMedia(kind)
    try {
      const uploaded = await uploadSocialImage(file, kind)
      if (kind === 'avatar') setAvatarAssetId(uploaded.assetId)
      else setBannerAssetId(uploaded.assetId)
    } catch {
      setState('failed')
    } finally {
      setUploadingMedia(null)
    }
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!profile.success) return
    setState('saving')
    try {
      const saved = await saveCreator(profile.data)
      setState('idle')
      if (saved) onSaved(saved)
    } catch (error) {
      if (error instanceof SaveRejected && error.status === 409) setState('taken')
      else setState(error instanceof SaveRejected && error.status === 422 ? 'refused' : 'failed')
    }
  }
  return (
    <form onSubmit={(event) => void save(event)} className="flex w-full flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          {avatarAssetId ? (
            <img
              src={`/api/assets/${avatarAssetId}`}
              alt=""
              className="size-12 rounded-pill border-2 border-marquee object-cover"
            />
          ) : (
            <CreatorFace face={face} frame={frame} className="size-12" />
          )}
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={rollRandomAvatar}
              className="gap-1.5"
            >
              <IconDice size={14} />
              {tc('social.profile.randomAvatar')}
            </Button>
            <label className="inline-flex min-h-9 cursor-pointer items-center rounded-pill border border-cream/20 bg-ink px-3 font-display text-caption font-bold text-cream hover:border-marquee">
              {uploadingMedia === 'avatar'
                ? tc('social.posts.uploading')
                : tc('social.profile.uploadAvatar')}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void onUpload(e.target.files?.[0], 'avatar')}
              />
            </label>
            <label className="inline-flex min-h-9 cursor-pointer items-center rounded-pill border border-cream/20 bg-ink px-3 font-display text-caption font-bold text-cream hover:border-marquee">
              {uploadingMedia === 'banner'
                ? tc('social.posts.uploading')
                : tc('social.profile.uploadBanner')}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void onUpload(e.target.files?.[0], 'banner')}
              />
            </label>
          </div>
        </div>
      </div>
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
      <label htmlFor={handleId} className="flex flex-col gap-1 font-display text-label font-bold">
        <span>{tc('social.profile.handleLabel')}</span>
        <div className="flex items-center gap-1 rounded-md border-2 border-cream/20 bg-ink px-3 focus-within:border-marquee">
          <span className="font-mono text-label text-cream-dim">@</span>
          <input
            id={handleId}
            value={handle}
            maxLength={24}
            placeholder={tc('social.profile.handlePlaceholder')}
            onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
            className="min-h-11 w-full bg-transparent font-mono text-body text-cream placeholder:text-muted focus:outline-none"
          />
        </div>
        {handleCheck.status !== 'idle' && (
          <span
            className={`text-micro font-bold ${
              handleCheck.status === 'ok'
                ? 'text-saved'
                : handleCheck.status === 'checking'
                  ? 'text-cream-dim'
                  : 'text-onair'
            }`}
          >
            {tc(`social.profile.handleStatus.${handleCheck.status}`)}
            {handleCheck.suggestion && (
              <button
                type="button"
                onClick={() => setHandle(handleCheck.suggestion ?? '')}
                className="ml-2 cursor-pointer text-marquee underline"
              >
                @{handleCheck.suggestion}
              </button>
            )}
          </span>
        )}
      </label>
      <PictureStrip
        legend={t('creator.form.face')}
        name="face"
        value={face}
        options={CHARACTERS.map((id) => ({ id, label: nameOf(libraryKey(id) as never) }))}
        onPick={(next) => {
          setFace(next)
          setAvatarAssetId(null)
        }}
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
        onPick={(id) => {
          setHome(id || null)
          setBannerAssetId(null)
        }}
      />
      {(state === 'failed' || state === 'refused' || state === 'taken') && (
        <p role="alert" className="text-label font-bold text-onair">
          {state === 'taken' ? tc('social.profile.handleStatus.taken') : t(`creator.form.${state}`)}
        </p>
      )}
      <Button
        type="submit"
        disabled={
          !profile.success ||
          state === 'saving' ||
          handleCheck.status === 'taken' ||
          handleCheck.status === 'reserved' ||
          handleCheck.status === 'invalid'
        }
      >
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
