import { type AssetId, assetUrl } from '@ep/assets'
import { type ClipModels, clipName } from '@ep/contracts'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { localizedHref } from '../../app/i18n.ts'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Input, TextArea } from '../../ui/Field.tsx'
import { MakerLogo } from '../../ui/Logo.tsx'
import { makerOf } from '../../ui/makers.ts'
import { ClipFilm } from './OwnClips.tsx'
import { useClipModels, useFilming } from './useFilming.ts'

interface ClipDialogProps {
  /** The place the clip begins with. */
  place: AssetId
  onFilmed: () => void
  onPick: (clip: string) => void
  onClose: () => void
}

/** Say what happens, see what it costs, and a few seconds are filmed from the picture of the place. */
export function ClipDialog({ place, onFilmed, onPick, onClose }: ClipDialogProps) {
  const { t } = useTranslation('studio')
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const models = useClipModels()
  const { stage, clip, film } = useFilming(onFilmed)
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (stage === 'filming') top.current?.scrollIntoView({ block: 'nearest' })
  }, [stage])
  return (
    <dialog
      ref={dialog}
      aria-label={t('clip.heading')}
      onClose={onClose}
      className="m-auto max-h-[94dvh] w-[min(56rem,96vw)] max-w-none flex-col gap-4 overflow-y-auto rounded-card border-3 border-ink bg-ink-soft p-4 text-cream shadow-stage backdrop:bg-ink/80 open:flex sm:p-5"
    >
      <header className="flex items-center justify-between gap-3">
        <h2 className="font-display text-title font-black italic">{t('clip.heading')}</h2>
        <Button size="sm" variant="ghost" onClick={() => dialog.current?.close()}>
          {t('close')}
        </Button>
      </header>
      <div className="flex min-w-0 flex-col gap-4 md:grid md:grid-cols-2 md:gap-6">
        <div className="flex min-w-0 flex-col gap-2">
          <div ref={top} className="relative">
            {clip ? (
              <ClipFilm key={clip.id} clip={clip} />
            ) : (
              <img
                src={assetUrl(place, 1024)}
                alt={t('clip.firstAlt')}
                className="aspect-video w-full rounded-md border-3 border-ink object-cover"
              />
            )}
            {stage === 'filming' && (
              <p
                role="status"
                className="absolute inset-0 flex items-center justify-center rounded-md bg-ink/70 p-6 text-center font-display text-lead font-bold motion-safe:animate-pulse"
              >
                {t('clip.filming')}
              </p>
            )}
          </div>
          {clip ? (
            <Button
              size="lg"
              onClick={() => {
                dialog.current?.close()
                onPick(clipName(clip.id))
              }}
            >
              {t('clip.use')}
            </Button>
          ) : (
            <p className="text-label text-cream-dim">{t('clip.first')}</p>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          {models === 'closed' && <p role="alert">{t('clip.why.closed')}</p>}
          {typeof models === 'object' && (
            <WishForm
              models={models}
              isBusy={stage === 'filming'}
              isAgain={clip !== null}
              onFilm={(wanted) => void film({ place, ...wanted })}
            />
          )}
          <Why why={stage} />
        </div>
      </div>
    </dialog>
  )
}

interface WishFormProps {
  models: ClipModels
  isBusy: boolean
  isAgain: boolean
  onFilm: (wanted: { name: string; wish: string; model: string }) => void
}

function WishForm({ models, isBusy, isAgain, onFilm }: WishFormProps) {
  const { t } = useTranslation('studio')
  const [wish, setWish] = useState('')
  const [name, setName] = useState('')
  const [chosen, setChosen] = useState<string>()
  const model = models.find(({ id }) => id === chosen) ?? models[0]
  if (!model) return null
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onFilm({ name: name.trim(), wish: wish.trim(), model: model.id })
  }
  const isReady = wish.trim().length > 2 && name.trim().length > 0 && !isBusy
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the control is inside */}
      <label className="flex flex-col gap-1">
        <span className="font-display text-caption font-bold text-cream-dim">{t('clip.wish')}</span>
        <TextArea
          rows={4}
          value={wish}
          maxLength={400}
          placeholder={t('clip.example')}
          onChange={(event) => setWish(event.target.value)}
        />
      </label>
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the control is inside */}
      <label className="flex flex-col gap-1">
        <span className="font-display text-caption font-bold text-cream-dim">{t('clip.name')}</span>
        <Input value={name} maxLength={40} onChange={(event) => setName(event.target.value)} />
      </label>
      <Choice
        label={t('clip.with')}
        value={model.id}
        options={models.map(({ id, hasSound, ...rest }) => ({
          value: id,
          label: t(hasSound ? 'clip.modelSound' : 'clip.model', rest),
          picture: <MakerLogo maker={makerOf({ id, name: rest.name })} className="size-4" />,
        }))}
        onPick={setChosen}
      />
      <Button
        type="submit"
        size="lg"
        variant={isAgain ? 'secondary' : 'primary'}
        disabled={!isReady}
      >
        {t(isAgain ? 'clip.again' : 'clip.go', { coins: model.coins })}
      </Button>
      <p className="text-caption text-cream-dim">{t('clip.fair')}</p>
    </form>
  )
}

function Why({ why }: { why: ReturnType<typeof useFilming>['stage'] }) {
  const { t } = useTranslation('studio')
  if (why === 'asking') return null
  if (why === 'filming') return <p className="text-label text-cream-dim">{t('clip.leave')}</p>
  return (
    <p role="alert" className="text-label font-bold text-onair">
      {t(`clip.why.${why}`)}{' '}
      {(why === 'no-coins' || why === 'full') && (
        <a
          href={localizedHref('/settings?tab=plan')}
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          {t(why === 'full' ? 'save.plans' : 'chat.topUp')}
        </a>
      )}
    </p>
  )
}
