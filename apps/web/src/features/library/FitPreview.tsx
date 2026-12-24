import { assetUrl } from '@ep/assets'
import { ownAsset } from '@ep/contracts'
import { type PointerEvent, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { type Drawing, type Look, paint } from './drawing.ts'
import { FRAME, type Placing } from './pictureFit.ts'

interface DrawnProps {
  drawing: Drawing
  look: Look
  className: string
}

/** A drawing the way it will stand on the stage. */
export function Drawn({ drawing, look, className }: DrawnProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { kind, isCut, placing } = look
  useEffect(() => {
    if (canvas.current) paint(canvas.current, drawing, { kind, isCut, placing })
  }, [drawing, kind, isCut, placing])
  const { width, height } = FRAME[kind]
  return <canvas ref={canvas} width={width / 2} height={height / 2} className={className} />
}

interface FitPreviewProps {
  drawing: Drawing
  look: Look
  /** The same character's first picture, to line a new expression up with. */
  ruler?: string
  onPlace: (placing: Placing) => void
}

/** The picture on a stage, next to somebody whose size is right. Dragging moves it. */
export function FitPreview({ drawing, look, ruler, onPlace }: FitPreviewProps) {
  const { t } = useTranslation('studio')
  const grip = useRef<{ x: number; y: number; placing: Placing; box: DOMRect } | null>(null)
  const isPlace = look.kind === 'place'
  const measure = ruler ? ownAsset(ruler, 'character') : 'cast.classroom-r301.ajarn-pae.neutral'
  const take = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    const picture = event.currentTarget.querySelector('canvas') ?? event.currentTarget
    const box = picture.getBoundingClientRect()
    grip.current = { x: event.clientX, y: event.clientY, placing: look.placing, box }
  }
  const drag = (event: PointerEvent) => {
    const from = grip.current
    if (!from) return
    onPlace({
      ...from.placing,
      x: from.placing.x + (event.clientX - from.x) / from.box.width,
      y: from.placing.y + (event.clientY - from.y) / from.box.height,
    })
  }
  const letGo = () => {
    grip.current = null
  }
  const person = 'absolute bottom-0 h-full aspect-square object-cover'
  return (
    <div
      onPointerDown={take}
      onPointerMove={drag}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      data-testid="fit-preview"
      className="relative aspect-[3/2] w-full shrink-0 cursor-grab touch-none overflow-hidden rounded-md border-3 border-ink bg-ink select-none active:cursor-grabbing"
    >
      {!isPlace && (
        <img
          src={assetUrl('backdrop.classroom-r301', 1024)}
          alt=""
          draggable={false}
          className="absolute inset-0 size-full object-cover opacity-60"
        />
      )}
      {isPlace && <Drawn drawing={drawing} look={look} className="absolute inset-0 size-full" />}
      <img
        src={assetUrl(measure, 512)}
        alt=""
        draggable={false}
        className={`${person} ${ruler ? 'left-1/2 -translate-x-1/2 opacity-40' : '-left-[8%]'}`}
      />
      {!isPlace && (
        <Drawn
          drawing={drawing}
          look={look}
          className={`${person} ${ruler ? 'left-1/2 -translate-x-1/2' : '-right-[8%]'}`}
        />
      )}
      <p className="absolute top-2 left-2 rounded-pill bg-ink/80 px-3 py-1 text-caption text-cream">
        {t(ruler ? 'own.lineUp' : 'own.drag')}
      </p>
    </div>
  )
}
