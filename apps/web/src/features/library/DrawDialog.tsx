import { assetUrl } from '@ep/assets'
import {
  CAST_POSES,
  type CastPose,
  type DrawModels,
  type OwnPicture,
  ownAsset,
  type PictureKind,
} from '@ep/contracts'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { localizedHref } from '../../app/i18n.ts'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { MakerLogo } from '../../ui/Logo.tsx'
import { makerOf } from '../../ui/makers.ts'
import { DrawForm } from './DrawForm.tsx'
import { ReferencePicker } from './ReferencePicker.tsx'
import { type DrawDraft, useDrawDraft } from './references.ts'
import { type NoDrawing, useDrawing, useDrawModels } from './useDrawing.ts'

const FACES = CAST_POSES.filter((pose) => pose !== 'neutral')

interface DrawDialogProps {
  kind: PictureKind
  /** A character the AI drew before, which gets more expressions. */
  from?: OwnPicture
  /** Pictures to start from. Without them it goes on with what was typed the last time. */
  refs?: string[]
  /** Everything of theirs that can be drawn from. */
  own: readonly OwnPicture[]
  /** It draws like the pictures they chose, not like the game. */
  hasOwnStyle: boolean
  onDrawn: () => void
  onPick?: (asset: string, name: string) => void
  onClose: () => void
}

/** Describe it, see what it costs, and it is drawn in the style of the game. */
export function DrawDialog(props: DrawDialogProps) {
  const { kind, from, refs, own, hasOwnStyle, onDrawn, onPick, onClose } = props
  const { t } = useTranslation('studio')
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const models = useDrawModels()
  const [chosen, setChosen] = useState<string>()
  const drawing = useDrawing(kind, from, onDrawn)
  const { stage, picture } = drawing
  const { draft, change, forget } = useDrawDraft(kind, refs)
  const [isChoosing, setIsChoosing] = useState(false)
  const draw = async (wanted: DrawDraft, model: string) => {
    if (await drawing.drawNew(wanted, model)) forget()
  }
  const model = typeof models === 'object' && (models.find(({ id }) => id === chosen) ?? models[0])
  const modelChoice = typeof models === 'object' && model && (
    <ModelChoice kind={kind} models={models} chosen={model.id} onPick={setChosen} />
  )
  const heading = t(from ? 'own.addPoses' : `draw.heading.${kind}`, { name: from?.name ?? '' })
  return (
    <dialog
      ref={dialog}
      aria-label={heading}
      // React also tells this one when a dialog inside it closes.
      onClose={({ target }) => target === dialog.current && onClose()}
      className="m-auto max-h-[94dvh] w-[min(56rem,96vw)] max-w-none flex-col gap-4 overflow-y-auto rounded-card border-3 border-ink bg-ink-soft p-4 text-cream shadow-stage backdrop:bg-ink/80 open:flex sm:p-5"
    >
      <header className="flex items-center justify-between gap-3">
        <h2 className="font-display text-title font-black italic">{heading}</h2>
        <Button size="sm" variant="ghost" onClick={() => dialog.current?.close()}>
          {t('close')}
        </Button>
      </header>
      {isChoosing && (
        <ReferencePicker
          own={own}
          chosen={draft.refs}
          onChange={(refs) => change({ refs })}
          onBrought={onDrawn}
          onDone={() => setIsChoosing(false)}
        />
      )}
      <div
        className={`min-w-0 flex-col gap-4 md:grid-cols-2 md:gap-6 ${isChoosing ? 'hidden' : 'flex md:grid'}`}
      >
        <Canvas kind={kind} picture={picture} pose={stage.at === 'drawing' ? stage.pose : null} />
        <div className="flex min-w-0 flex-col gap-4">
          {!from && (
            <p className="text-label text-cream-dim">
              {t(hasOwnStyle ? 'draw.style.own' : 'draw.style.game')}
            </p>
          )}
          {models === 'closed' && <p role="alert">{t('draw.why.closed')}</p>}
          {picture && onPick && (
            <Button
              size="lg"
              onClick={() => {
                dialog.current?.close()
                onPick(ownAsset(picture.id, kind), picture.name)
              }}
            >
              {t('draw.use')}
            </Button>
          )}
          {model && picture && kind === 'character' && <Faces drawing={drawing} model={model} />}
          {model && from && modelChoice}
          {picture && !from && (
            <Button
              variant="secondary"
              onClick={() => change({ refs: [ownAsset(picture.id, kind)], wish: '' })}
            >
              {t('refs.goOn')}
            </Button>
          )}
          {model && !from && (
            <DrawForm
              kind={kind}
              own={own}
              draft={draft}
              model={model}
              isBusy={stage.at === 'drawing'}
              isAgain={picture !== null}
              onChange={change}
              onAddReference={() => setIsChoosing(true)}
              onDraw={(wanted) => void draw(wanted, model.id)}
            >
              {modelChoice}
            </DrawForm>
          )}
          <Why why={stage.at} />
        </div>
      </div>
    </dialog>
  )
}

type Drawing = ReturnType<typeof useDrawing>
type Model = DrawModels[number]

interface CanvasProps {
  kind: PictureKind
  picture: Drawing['picture']
  pose: CastPose | null
}

function Canvas({ kind, picture, pose }: CanvasProps) {
  const { t } = useTranslation('studio')
  const [looking, setLooking] = useState<CastPose>('neutral')
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (pose) top.current?.scrollIntoView({ block: 'nearest' })
  }, [pose])
  const shape = kind === 'place' ? 'aspect-3/2' : 'aspect-square'
  const shown = picture?.poses.includes(looking) ? looking : 'neutral'
  const urlOf = (face: CastPose, width: number) =>
    picture
      ? assetUrl(ownAsset(picture.id, kind).replace('neutral', face) as `own.${string}`, width)
      : ''
  const url = urlOf(shown, 1024)
  const [opened, setOpened] = useState('')
  const isOpening = picture !== null && !pose && opened !== url
  return (
    <div
      ref={top}
      className={`min-w-0 flex-col gap-2 ${picture || pose ? 'flex' : 'hidden md:flex'}`}
    >
      <div
        className={`relative ${shape} w-full shrink-0 overflow-hidden rounded-md border-3 border-ink bg-cream text-ink`}
      >
        {picture ? (
          <img
            src={url}
            alt={picture.name}
            // Also when it cannot be opened, or this would never end.
            onLoad={() => setOpened(url)}
            onError={() => setOpened(url)}
            className="size-full object-contain"
          />
        ) : (
          <p className="flex size-full items-center justify-center p-8 text-center font-display text-lead font-bold">
            {pose ? '' : t(`draw.empty.${kind}`)}
          </p>
        )}
        {isOpening && (
          <p
            role="status"
            className="absolute inset-0 flex items-center justify-center font-display text-lead font-bold motion-safe:animate-pulse"
          >
            {t('own.opening')}
          </p>
        )}
        {pose && (
          <p
            role="status"
            className="absolute inset-0 flex items-center justify-center bg-ink/70 p-6 text-center font-display text-lead font-bold text-cream motion-safe:animate-pulse"
          >
            {picture && kind === 'character' && pose !== 'neutral'
              ? t('draw.drawingPose', { pose: t(`pose.${pose}`) })
              : t('draw.drawing')}
          </p>
        )}
      </div>
      {picture && picture.poses.length > 1 && (
        <Choice<CastPose>
          label={t('draw.look')}
          value={shown}
          options={picture.poses.map((value) => ({ value, label: t(`pose.${value}`) }))}
          onPick={setLooking}
        />
      )}
    </div>
  )
}

interface ModelChoiceProps {
  kind: PictureKind
  models: DrawModels
  chosen: string
  onPick: (id: string) => void
}

function ModelChoice({ kind, models, chosen, onPick }: ModelChoiceProps) {
  const { t } = useTranslation('studio')
  const options = models.map(({ id, name, coins }) => ({
    value: id,
    label: t('draw.model', { name, coins: coins[kind] }),
    picture: <MakerLogo maker={makerOf({ id, name })} className="size-4" />,
  }))
  return <Choice label={t('draw.with')} value={chosen} options={options} onPick={onPick} />
}

function Faces({ drawing, model }: { drawing: Drawing; model: Model }) {
  const { t } = useTranslation('studio')
  const { stage, picture, drawPoses } = drawing
  const missing = FACES.filter((pose) => !picture?.poses.includes(pose))
  if (missing.length === 0) return null
  const { character: coins } = model.coins
  const isBusy = stage.at === 'drawing'
  return (
    <fieldset disabled={isBusy} className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1 font-display text-caption font-bold text-cream-dim">
        {t('draw.faces')}
      </legend>
      <div className="flex flex-wrap gap-2">
        {missing.map((pose) => (
          <Button
            key={pose}
            size="sm"
            variant="secondary"
            onClick={() => void drawPoses([pose], model.id)}
          >
            {t('draw.face', { pose: t(`pose.${pose}`), coins })}
          </Button>
        ))}
        {missing.length > 1 && (
          <Button size="sm" variant="secondary" onClick={() => void drawPoses(missing, model.id)}>
            {t('draw.allFaces', { coins: coins * missing.length })}
          </Button>
        )}
      </div>
    </fieldset>
  )
}

function Why({ why }: { why: NoDrawing | 'asking' | 'drawing' }) {
  const { t } = useTranslation('studio')
  if (why === 'asking') return null
  if (why === 'drawing') return <p className="text-label text-cream-dim">{t('draw.leave')}</p>
  return (
    <p role="alert" className="text-label font-bold text-onair">
      {t(`draw.why.${why}`)}{' '}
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
