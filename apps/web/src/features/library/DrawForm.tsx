import {
  type DrawModels,
  drawCoins,
  type OwnPicture,
  type PictureKind,
  REFERENCE_LIMIT,
} from '@ep/contracts'
import type { FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Input, TextArea } from '../../ui/Field.tsx'
import { type DrawDraft, pictureUrl, useReference } from './references.ts'

interface DrawFormProps {
  kind: PictureKind
  own: readonly OwnPicture[]
  draft: DrawDraft
  model: DrawModels[number]
  isBusy: boolean
  /** Something was drawn already, so drawing is no longer the next thing to do. */
  isAgain: boolean
  onChange: (part: Partial<DrawDraft>) => void
  onAddReference: () => void
  onDraw: (draft: DrawDraft) => void
  /** The choice of who draws. */
  children: ReactNode
}

/** What goes into a drawing: who draws, what it starts from, and what is wanted. */
export function DrawForm(props: DrawFormProps) {
  const { kind, draft, model, isBusy, isAgain, onChange, onDraw, children } = props
  const { t } = useTranslation('studio')
  const { wish, name, refs } = draft
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onDraw({ wish: wish.trim(), name: name.trim(), refs })
  }
  const isReady = wish.trim().length > 2 && name.trim().length > 0 && !isBusy
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      {children}
      <References {...props} />
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the control is inside */}
      <label className="flex flex-col gap-1">
        <span className="font-display text-caption font-bold text-cream-dim">{t('draw.wish')}</span>
        <TextArea
          rows={3}
          value={wish}
          maxLength={400}
          placeholder={refs.length > 0 ? t('refs.example') : t(`draw.example.${kind}`)}
          onChange={(event) => onChange({ wish: event.target.value })}
        />
      </label>
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the control is inside */}
      <label className="flex flex-col gap-1">
        <span className="font-display text-caption font-bold text-cream-dim">
          {t(`own.name.${kind}`)}
        </span>
        <Input
          value={name}
          maxLength={40}
          onChange={(event) => onChange({ name: event.target.value })}
        />
      </label>
      <Button
        type="submit"
        size="lg"
        variant={isAgain ? 'secondary' : 'primary'}
        disabled={!isReady}
      >
        {t(isAgain ? 'draw.again' : 'draw.go', {
          coins: drawCoins(model, kind, refs.length),
        })}
      </Button>
      <p className="text-caption text-cream-dim">{t('draw.fair')}</p>
    </form>
  )
}

function References({ own, model, draft: { refs }, onChange, onAddReference }: DrawFormProps) {
  const { t } = useTranslation('studio')
  const look = useReference(own)
  const shown = refs.flatMap((asset) => look(asset) ?? [])
  const { coinsPerReference: coins } = model
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 font-display text-caption font-bold text-cream-dim">
        {t('refs.heading', { count: shown.length, limit: REFERENCE_LIMIT })}
      </legend>
      <ul className="flex flex-wrap gap-2">
        {shown.map(({ asset, name, kind }, index) => (
          <li
            key={asset}
            className="relative size-20 overflow-hidden rounded-md border-2 border-cream/25 bg-cream"
          >
            <img
              src={pictureUrl(asset, 256)}
              alt={t('refs.numbered', { number: index + 1, name })}
              className={`size-full object-cover ${kind === 'place' ? '' : 'object-top'}`}
            />
            <span
              aria-hidden="true"
              className="absolute bottom-1 left-1 flex size-5 items-center justify-center rounded-pill bg-ink font-display text-caption font-black text-cream"
            >
              {index + 1}
            </span>
            <button
              type="button"
              aria-label={t('refs.remove', { name })}
              onClick={() => onChange({ refs: refs.filter((it) => it !== asset) })}
              className="absolute top-0 right-0 flex size-11 cursor-pointer items-start justify-end p-1 focus-visible:outline-3 focus-visible:outline-marquee"
            >
              <span className="flex size-6 items-center justify-center rounded-pill bg-ink text-caption text-cream">
                ✕
              </span>
            </button>
          </li>
        ))}
        {shown.length < REFERENCE_LIMIT && (
          <li>
            <button
              type="button"
              onClick={onAddReference}
              className="flex h-20 min-w-20 cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed border-cream/35 px-3 font-display text-caption font-bold text-cream-dim hover:border-marquee hover:text-cream focus-visible:outline-3 focus-visible:outline-cream"
            >
              <span aria-hidden="true" className="text-title leading-none">
                +
              </span>
              {t('refs.add')}
            </button>
          </li>
        )}
      </ul>
      {shown.length > 0 && (
        <p className="mt-1 text-caption text-cream-dim">{t('refs.price', { coins })}</p>
      )}
      {shown.some(({ isNew }) => isNew) && (
        <p className="mt-1 text-caption text-marquee">{t('refs.seen')}</p>
      )}
    </fieldset>
  )
}
