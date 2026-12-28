import { type StoryThing, THING_LIMITS } from '@ep/contracts'
import { putThing } from '@ep/contracts/story-edit'
import { type KeyboardEvent, type PointerEvent, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { THING_BOX, thingStyle } from '../../stage/ThingPicture.tsx'
import { useStudioContext } from './studioContext.ts'

const NUDGE = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
} as const
const within = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

interface Grip {
  x: number
  y: number
  thing: StoryThing
  box: DOMRect
  /** The corner makes it larger; anywhere else carries it. */
  isCorner: boolean
  field: string
}

function dragged({ x, y, thing, box, isCorner }: Grip, { clientX, clientY }: PointerEvent) {
  const [right, down] = [((clientX - x) / box.width) * 100, ((clientY - y) / box.height) * 100]
  if (isCorner)
    return { ...thing, size: within(thing.size - down, THING_LIMITS.minSize, THING_LIMITS.maxSize) }
  return { ...thing, x: within(thing.x + right, 0, 100), y: within(thing.y + down, 0, 100) }
}

/** Lies over the picture of the place: drag things where they belong, or pull the corner to size them. */
export function ThingHandles({ scene, things }: { scene: string; things: readonly StoryThing[] }) {
  const { edit, goTo, spot } = useStudioContext()
  const { t } = useTranslation('studio')
  const floor = useRef<HTMLDivElement>(null)
  const grip = useRef<Grip | null>(null)

  const take = (event: PointerEvent<HTMLButtonElement>, thing: StoryThing) => {
    if (event.button !== 0 || !floor.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    grip.current = {
      x: event.clientX,
      y: event.clientY,
      thing,
      box: floor.current.getBoundingClientRect(),
      isCorner: (event.target as HTMLElement).dataset.corner !== undefined,
      field: `${thing.id}-drag-${event.timeStamp}`,
    }
    goTo({ thing: thing.id })
  }
  const drag = (event: PointerEvent) => {
    if (grip.current) edit(putThing(scene, dragged(grip.current, event)), grip.current.field)
  }
  const nudge = (event: KeyboardEvent, thing: StoryThing) => {
    const by = NUDGE[event.key as keyof typeof NUDGE]
    if (!by) return
    event.preventDefault()
    event.stopPropagation()
    const moved = { x: within(thing.x + by[0], 0, 100), y: within(thing.y + by[1], 0, 100) }
    edit(putThing(scene, { ...thing, ...moved }), `${thing.id}-nudge`)
  }
  return (
    <div className="@container-size pointer-events-none absolute inset-0 overflow-hidden">
      <div
        ref={floor}
        className="absolute top-1/2 left-1/2 h-[max(100cqh,66.67cqw)] w-[max(100cqw,150cqh)] -translate-1/2"
      >
        {things.map((thing) => {
          const isChosen = thing.id === spot.thing
          return (
            <button
              key={thing.id}
              type="button"
              aria-pressed={isChosen}
              aria-label={t('thing.move', { name: thing.name || t('empty.name') })}
              onPointerDown={(event) => take(event, thing)}
              onPointerMove={drag}
              onPointerUp={() => {
                grip.current = null
              }}
              onPointerCancel={() => {
                grip.current = null
              }}
              onClick={() => goTo({ thing: thing.id })}
              onKeyDown={(event) => nudge(event, thing)}
              style={{ ...thingStyle(thing), aspectRatio: 1 }}
              className={`${THING_BOX} pointer-events-auto min-h-8 min-w-8 cursor-move touch-none rounded-sm border-2 border-dashed hover:border-cream focus-visible:outline-3 focus-visible:outline-cream ${isChosen ? 'border-marquee' : 'border-transparent'}`}
            >
              {isChosen && (
                <span
                  data-corner
                  className="absolute -top-3 -right-3 size-6 cursor-ns-resize rounded-pill border-2 border-ink bg-marquee"
                />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
