import { type CastPose, type OwnPicture, ownAsset, type PictureKind } from '@ep/contracts'
import { type DragEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { localizedHref } from '../../app/i18n.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Input } from '../../ui/Field.tsx'
import { Slider } from '../../ui/Slider.tsx'
import { Switch } from '../../ui/Switch.tsx'
import { FitPreview } from './FitPreview.tsx'
import { PoseSlots } from './PoseSlots.tsx'
import { type Import, useImport } from './useImport.ts'

const FILES = 'image/png,image/webp,image/jpeg'
const FIRST_FILES = 'own-first-files'

interface ImportDialogProps {
  kind: PictureKind
  /** The character that gets more expressions, instead of a new one. */
  addTo?: OwnPicture
  onSaved: (asset: string, name: string) => void
  onClose: () => void
}

/** Brings somebody's own drawing in: choose, stand it right, say whose it is. */
export function ImportDialog({ kind, addTo, onSaved, onClose }: ImportDialogProps) {
  const { t } = useTranslation('studio')
  const dialog = useRef<HTMLDialogElement>(null)
  const bring = useImport(kind, addTo)
  const [chosen, setChosen] = useState<CastPose>('neutral')
  useEffect(() => dialog.current?.showModal(), [])
  const { drawings, poses, status, details } = bring
  const pose = drawings[chosen] ? chosen : poses[0]
  const drawing = pose && drawings[pose]
  const isSaving = status.step === 'saving'
  const isComplete =
    poses.length > 0 &&
    (addTo !== undefined || (drawings.neutral && details.name && details.isMine))
  const save = async () => {
    const id = await bring.save()
    if (!id) return
    dialog.current?.close()
    onSaved(ownAsset(id, kind), details.name)
  }
  const drop = (event: DragEvent) => {
    event.preventDefault()
    if (!isSaving) void bring.open([...event.dataTransfer.files])
  }
  const heading = t(addTo ? 'own.addPoses' : `own.heading.${kind}`, { name: addTo?.name ?? '' })
  return (
    <dialog
      ref={dialog}
      aria-label={heading}
      onClose={onClose}
      onCancel={(event) => isSaving && event.preventDefault()}
      onDragOver={(event) => event.preventDefault()}
      onDrop={drop}
      className={`m-auto max-h-[94dvh] ${drawing ? 'w-[min(66rem,96vw)]' : 'w-[min(40rem,96vw)]'} max-w-none flex-col gap-4 overflow-y-auto rounded-card border-3 border-ink bg-ink-soft p-4 text-cream shadow-stage backdrop:bg-ink/80 open:flex sm:p-5`}
    >
      <header className="flex items-center justify-between gap-3">
        <h2 className="font-display text-title font-black italic">{heading}</h2>
        <Button
          size="sm"
          variant="ghost"
          disabled={isSaving}
          onClick={() => dialog.current?.close()}
        >
          {t('close')}
        </Button>
      </header>
      {drawing ? (
        <fieldset
          disabled={isSaving}
          className="flex min-w-0 flex-col gap-4 lg:grid lg:grid-cols-[3fr_2fr] lg:gap-6"
        >
          <div className="flex min-w-0 flex-col gap-4">
            <FitPreview
              drawing={drawing}
              look={bring.look}
              onPlace={bring.setPlacing}
              {...(addTo && { ruler: addTo.id })}
            />
            {kind === 'character' && (
              <PoseSlots
                bring={bring}
                chosen={pose}
                taken={addTo?.poses ?? []}
                onChoose={setChosen}
              />
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <FitControls bring={bring} hasBackground={drawing.cut !== null} />
            {!addTo && <Details bring={bring} />}
            <Status bring={bring} />
            <Button size="lg" disabled={!isComplete || isSaving} onClick={() => void save()}>
              {status.step === 'saving'
                ? t('own.saving', { done: status.done, total: status.total })
                : t('own.save')}
            </Button>
          </div>
        </fieldset>
      ) : (
        <>
          <FirstFiles kind={kind} onFiles={(files) => void bring.open(files)} />
          <Status bring={bring} />
        </>
      )}
    </dialog>
  )
}

function FirstFiles({ kind, onFiles }: { kind: PictureKind; onFiles: (files: File[]) => void }) {
  const { t } = useTranslation('studio')
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border-3 border-dashed border-cream/30 px-4 py-10 text-center">
      <p className="font-display text-lead font-bold">{t('own.drop')}</p>
      <p className="max-w-md text-label text-cream-dim">{t(`own.hint.${kind}`)}</p>
      <label
        htmlFor={FIRST_FILES}
        className={`${buttonClass()} has-focus-visible:outline-3 has-focus-visible:outline-cream`}
      >
        {t('own.choose')}
        <input
          id={FIRST_FILES}
          type="file"
          accept={FILES}
          multiple={kind === 'character'}
          onChange={(event) => onFiles([...(event.target.files ?? [])])}
          className="sr-only"
        />
      </label>
    </div>
  )
}

interface FitControlsProps {
  bring: Import
  hasBackground: boolean
}

function FitControls({ bring, hasBackground }: FitControlsProps) {
  const { t } = useTranslation('studio')
  const { look, setPlacing, isCut, setCut } = bring
  const { placing, kind } = look
  const percent = (part: number) => Math.round(part * 100)
  return (
    <>
      <Slider
        label={t('own.size')}
        min={kind === 'place' ? 100 : 40}
        max={250}
        step={2}
        value={percent(placing.scale)}
        text={`${percent(placing.scale)}%`}
        onChange={(size) => setPlacing({ ...placing, scale: size / 100 })}
      />
      <div className="grid grid-cols-2 gap-3">
        {(['x', 'y'] as const).map((way) => (
          <Slider
            key={way}
            label={t(`own.move.${way}`)}
            min={-60}
            max={60}
            value={Math.max(-60, Math.min(60, percent(placing[way])))}
            onChange={(by) => setPlacing({ ...placing, [way]: by / 100 })}
          />
        ))}
      </div>
      {kind === 'character' && hasBackground && (
        <Switch isOn={isCut} onChange={setCut}>
          <strong className="block font-display text-label">{t('own.cut')}</strong>
          <span className="text-caption text-cream-dim">{t('own.cutHint')}</span>
        </Switch>
      )}
    </>
  )
}

function Details({ bring: { look, details, setDetails } }: { bring: Import }) {
  const { t } = useTranslation('studio')
  return (
    <>
      <div className="grid gap-3 sm:max-lg:grid-cols-2">
        {(['name', 'artist'] as const).map((field) => (
          // biome-ignore lint/a11y/noLabelWithoutControl: the control is inside
          <label key={field} className="flex flex-col gap-1">
            <span className="font-display text-caption font-bold text-cream-dim">
              {t(field === 'name' ? `own.name.${look.kind}` : 'own.artist')}
            </span>
            <Input
              value={details[field]}
              maxLength={40}
              placeholder={field === 'artist' ? t('own.artistHint') : undefined}
              onChange={(event) => setDetails({ ...details, [field]: event.target.value })}
            />
          </label>
        ))}
      </div>
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the control is inside */}
      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <Input
          type="checkbox"
          checked={details.isMine}
          onChange={(event) => setDetails({ ...details, isMine: event.target.checked })}
        />
        <span className="text-label">{t('own.mine')}</span>
      </label>
      <p className="text-caption text-cream-dim">{t('own.whoSees')}</p>
    </>
  )
}

function Status({ bring: { status } }: { bring: Import }) {
  const { t } = useTranslation('studio')
  if (status.step === 'opening') return <p role="status">{t('own.opening')}</p>
  if (status.step === 'choosing' || status.step === 'saving') return null
  return (
    <p role="alert" className="text-label font-bold text-onair">
      {t(`own.${status.step}`)}{' '}
      {status.step === 'full' && (
        <a
          href={localizedHref('/settings?tab=plan')}
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          {t('save.plans')}
        </a>
      )}
    </p>
  )
}
