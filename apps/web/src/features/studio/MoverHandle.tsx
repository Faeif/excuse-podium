import { assetSrcSet, assetUrl } from '@ep/assets'
import type { StagedMove } from '@ep/contracts'
import { type PointerEvent, type RefObject, useRef } from 'react'
import { frameAt, type Placing, styleOf } from '../../stage/effects/moves.ts'
import { isDrawn } from './library.ts'
import { useStudioContext } from './studioContext.ts'
import type { Mover } from './useMover.ts'

const TAP_PX = 6
const toDegrees = 180 / Math.PI

interface Grip {
  x: number
  y: number
  placing: Placing
  /** The corner turns and grows them; anywhere else carries them. */
  isCorner: boolean
  /** Their feet, which stay where they are while they turn and grow. */
  feet: { x: number; y: number }
  box: DOMRect
  field: string
  hasMoved: boolean
}

function turned({ placing, feet, x, y }: Grip, event: PointerEvent): Partial<Placing> {
  const from = { x: x - feet.x, y: y - feet.y }
  const to = { x: event.clientX - feet.x, y: event.clientY - feet.y }
  const by = Math.atan2(to.y, to.x) - Math.atan2(from.y, from.x)
  // The short way round, so crossing the left side does not spin them.
  const angle = Math.atan2(Math.sin(by), Math.cos(by)) * toDegrees
  return {
    size: (placing.size * Math.hypot(to.x, to.y)) / Math.max(1, Math.hypot(from.x, from.y)),
    tilt: placing.tilt + angle,
  }
}

const carried = ({ placing, box, x, y }: Grip, event: PointerEvent): Partial<Placing> => ({
  x: placing.x + ((event.clientX - x) / box.width) * 100,
  y: placing.y + ((event.clientY - y) / box.height) * 100,
})

interface MoverHandleProps {
  stage: RefObject<HTMLElement | null>
  mover: Mover
  isRecording: boolean
  /** The finger is down, so the clock starts. */
  onRecord: () => void
  /** Where a recorded drag has got to. */
  hand: RefObject<Placing | null>
  onLetGo: () => void
}

/** Lies over the stage: drag to carry whoever is being moved, or pull the corner to turn and grow them. */
export function MoverHandle({
  stage,
  mover,
  isRecording,
  onRecord,
  hand,
  onLetGo,
}: MoverHandleProps) {
  const { story, goTo } = useStudioContext()
  const { placing, place, move, frame, frames } = mover
  const grip = useRef<Grip | null>(null)

  const take = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const box = event.currentTarget.getBoundingClientRect()
    grip.current = {
      x: event.clientX,
      y: event.clientY,
      placing,
      box,
      feet: {
        x: box.left + box.width * (0.5 + placing.x / 100),
        y: box.bottom + (box.height * placing.y) / 100,
      },
      isCorner: !isRecording && (event.target as HTMLElement).dataset.corner !== undefined,
      field: `drag-${event.timeStamp}`,
      hasMoved: false,
    }
    if (isRecording) {
      hand.current = placing
      onRecord()
    }
  }
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const held = grip.current
    if (!held) return
    held.hasMoved ||= Math.hypot(event.clientX - held.x, event.clientY - held.y) > TAP_PX
    if (!held.hasMoved) return
    const change = held.isCorner ? turned(held, event) : carried(held, event)
    if (isRecording) hand.current = { ...held.placing, ...change }
    else place(change, held.field)
  }
  const letGo = (event: PointerEvent<HTMLDivElement>) => {
    const held = grip.current
    grip.current = null
    if (isRecording) return onLetGo()
    if (held && !held.hasMoved && !held.isCorner) goTo({ mover: nearest(stage, event) ?? move.who })
  }

  const portrait = story.cast.find(({ id }) => id === move.who)?.portrait
  return (
    <>
      <Ghosts move={move} frame={frame} frames={frames} portrait={portrait} />
      <div
        data-testid="mover"
        onPointerDown={take}
        onPointerMove={drag}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        className={`-z-1 absolute inset-x-0 top-2 bottom-0 touch-none ${isRecording ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
      >
        {!isRecording && (
          <div
            aria-hidden="true"
            style={{ transform: styleOf(placing) }}
            className="pointer-events-none flex size-full origin-bottom items-end justify-center"
          >
            <div className="relative aspect-square h-full max-w-full rounded-md border-2 border-marquee border-dashed">
              <span
                data-corner=""
                style={{ transform: `scale(${100 / placing.size})` }}
                className="pointer-events-auto absolute top-0 right-0 flex size-11 cursor-nesw-resize items-center justify-center rounded-pill border-3 border-ink bg-marquee font-black text-ink"
              >
                ⤢
              </span>
            </div>
          </div>
        )}
      </div>
    </>
  )
}

/** Whoever stands closest to where the stage was tapped. */
function nearest({ current }: RefObject<HTMLElement | null>, { clientX }: PointerEvent) {
  const away = (actor: HTMLElement) => {
    const { left, width } = actor.getBoundingClientRect()
    return Math.abs(left + width / 2 - clientX)
  }
  return [...(current?.querySelectorAll<HTMLElement>('[data-actor]') ?? [])].toSorted(
    (a, b) => away(a) - away(b),
  )[0]?.dataset.actor
}

/** A shade of the keys before and after this frame, the way drawn animation is lined up. */
function Ghosts({
  move,
  frame,
  frames,
  portrait,
}: {
  move: StagedMove
  frame: number
  frames: number
  portrait: string | undefined
}) {
  if (!portrait || !isDrawn(portrait)) return null
  const on = (key: { at: number }) => frameAt(key.at, frames)
  const keys = [
    move.keys.findLast((key) => on(key) < frame),
    move.keys.find((key) => on(key) > frame),
  ].filter((key) => key !== undefined)
  return keys.map((key) => (
    <div
      key={key.at}
      data-ghost=""
      aria-hidden="true"
      style={{ transform: styleOf(key) }}
      className="-z-10 pointer-events-none absolute inset-x-0 top-2 bottom-0 flex origin-bottom items-end justify-center opacity-30"
    >
      <img
        src={assetUrl(portrait, 512)}
        srcSet={assetSrcSet(portrait)}
        sizes="40vw"
        alt=""
        className="aspect-square h-full max-w-full object-contain object-bottom"
      />
    </div>
  ))
}
