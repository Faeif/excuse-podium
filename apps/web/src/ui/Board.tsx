import {
  type DragEvent,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  type BoardView,
  type Box,
  firstLook,
  fitAll,
  reveal,
  type Size,
  zoomAt,
} from './boardView.ts'

const STEP = 1.25
/** A finger never holds quite still while it taps. */
const TAP_PX = 5
const GRID = 24

interface BoardProps {
  /** How large everything on it is together. */
  size: Size
  /** Kept in sight whenever it changes. */
  current?: Box | undefined
  /** Buttons next to the ones that zoom. */
  tools?: ReactNode
  /** There is little space, and two fingers zoom as well. */
  isSmall?: boolean
  className?: string
  /** Placed by themselves, counted in pixels at full size. */
  children: ReactNode
}

/** A surface to look around on: drag or scroll to move, pinch or ctrl and scroll to zoom. */
export function Board({
  size,
  current,
  tools,
  isSmall = false,
  className = '',
  children,
}: BoardProps) {
  const { t } = useTranslation()
  const { frame, view, zoom, fit, hands } = useBoard(size, current)
  const grid = useId()
  const gap = GRID * view.scale * (view.scale < 0.5 ? 2 : 1)
  return (
    <div className={`relative min-h-0 min-w-0 bg-ink ${className}`}>
      <div
        ref={frame}
        data-board
        {...hands}
        className="absolute inset-0 cursor-grab touch-none select-none overflow-clip active:cursor-grabbing"
      >
        <svg aria-hidden="true" className="absolute inset-0 size-full">
          <defs>
            <pattern
              id={grid}
              x={view.x}
              y={view.y}
              width={gap}
              height={gap}
              patternUnits="userSpaceOnUse"
            >
              <circle cx="1" cy="1" r="1" className="fill-cream/15" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${grid})`} />
        </svg>
        <div
          style={{ ...size, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
          className="absolute top-0 left-0 origin-top-left"
        >
          {children}
        </div>
      </div>
      <div className="absolute right-2 bottom-2 z-10 flex items-center rounded-pill border-2 border-cream/20 bg-ink-soft/95 px-1">
        {tools}
        <span className={isSmall ? 'max-lg:hidden' : 'contents'}>
          <BoardButton label={t('board.out')} onClick={() => zoom(1 / STEP)}>
            −
          </BoardButton>
        </span>
        <BoardButton label={t('board.fit')} onClick={fit}>
          <span className="tabular-nums">{Math.round(view.scale * 100)}%</span>
        </BoardButton>
        <span className={isSmall ? 'max-lg:hidden' : 'contents'}>
          <BoardButton label={t('board.in')} onClick={() => zoom(STEP)}>
            +
          </BoardButton>
        </span>
      </div>
    </div>
  )
}

export function BoardButton({
  label,
  isOn,
  onClick,
  children,
}: {
  label: string
  isOn?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={isOn}
      onClick={onClick}
      className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-pill px-2 font-display text-caption font-bold text-cream-dim hover:text-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:text-marquee"
    >
      {children}
    </button>
  )
}

const center = (a: { x: number; y: number }, b = a) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

function useBoard(size: Size, current: Box | undefined) {
  const frame = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<BoardView>({ x: 0, y: 0, scale: 1 })
  const screen = useRef<Size>({ width: 0, height: 0 })
  /** Until somebody looks around, everything stays in sight, also when more is added. */
  const isTouched = useRef(false)
  const { width, height } = size

  const { x = 0, y = 0, width: w = 0, height: h = 0 } = current ?? {}
  const box = useRef({ x, y, width: w, height: h })
  box.current = { x, y, width: w, height: h }

  const fit = () => {
    isTouched.current = false
    setView(fitAll({ width, height }, screen.current))
  }
  const look = useCallback((change: (view: BoardView) => BoardView) => {
    isTouched.current = true
    setView(change)
  }, [])

  useLayoutEffect(() => {
    const board = frame.current
    if (!board) return
    const measure = () => {
      screen.current = { width: board.clientWidth, height: board.clientHeight }
      if (isTouched.current || screen.current.width === 0) return
      const first = firstLook({ width, height }, screen.current)
      setView(box.current.width > 0 ? reveal(first, box.current, screen.current) : first)
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(board)
    return () => watch.disconnect()
  }, [width, height])

  useEffect(() => {
    if (w > 0 && screen.current.width > 0)
      setView((now) => reveal(now, { x, y, width: w, height: h }, screen.current))
  }, [x, y, w, h])

  useEffect(() => {
    const board = frame.current
    if (!board) return
    // React listens to wheels passively, and then the page would zoom as well.
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const { left, top } = board.getBoundingClientRect()
      const at = { x: event.clientX - left, y: event.clientY - top }
      if (event.ctrlKey || event.metaKey)
        return look((now) => zoomAt(now, Math.exp(-event.deltaY * 0.01), at))
      look((now) => ({ ...now, x: now.x - event.deltaX, y: now.y - event.deltaY }))
    }
    board.addEventListener('wheel', onWheel, { passive: false })
    return () => board.removeEventListener('wheel', onWheel)
  }, [look])

  const zoom = (by: number) => {
    const { width: across, height: down } = screen.current
    look((now) => zoomAt(now, by, { x: across / 2, y: down / 2 }))
  }
  return { frame, view, zoom, fit, hands: useHands(look, screen) }
}

/** One finger or the mouse moves the board, two fingers also zoom it. */
function useHands(
  look: (change: (view: BoardView) => BoardView) => void,
  screen: { current: Size },
) {
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const travelled = useRef(0)
  const spot = ({ clientX, clientY, currentTarget }: PointerEvent<HTMLElement>) => {
    const { left, top } = currentTarget.getBoundingClientRect()
    return { x: clientX - left, y: clientY - top }
  }
  const lift = ({ pointerId }: PointerEvent) => fingers.current.delete(pointerId)
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      // Whatever can be moved by itself keeps its own drag.
      if ((event.target as HTMLElement).closest('[data-own-drag]')) return
      if (fingers.current.size === 0) travelled.current = 0
      fingers.current.set(event.pointerId, spot(event))
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const held = fingers.current
      const from = held.get(event.pointerId)
      if (!from) return
      const to = spot(event)
      const other = [...held].find(([id]) => id !== event.pointerId)?.[1]
      travelled.current += Math.hypot(to.x - from.x, to.y - from.y)
      if (travelled.current < TAP_PX) return
      event.currentTarget.setPointerCapture(event.pointerId)
      held.set(event.pointerId, to)
      const [before, after] = [center(from, other), center(to, other)]
      const spread = other
        ? Math.hypot(to.x - other.x, to.y - other.y) /
          Math.max(1, Math.hypot(from.x - other.x, from.y - other.y))
        : 1
      look((now) => {
        const { x, y, scale } = zoomAt(now, spread, before)
        return { scale, x: x + after.x - before.x, y: y + after.y - before.y }
      })
    },
    onPointerUp: lift,
    onPointerCancel: lift,
    /** Or the browser would carry off the picture under the pointer instead. */
    onDragStart: (event: DragEvent) => event.preventDefault(),
    /** The end of a drag is not a tap on the card it began on. */
    onClickCapture: (event: MouseEvent) => {
      if (travelled.current < TAP_PX || event.detail === 0) return
      event.stopPropagation()
      event.preventDefault()
    },
    /** The tab key can reach a card that is out of sight. */
    onFocusCapture: ({ target, currentTarget }: FocusEvent<HTMLElement>) => {
      if (!target.matches(':focus-visible')) return
      const [card, board] = [target.getBoundingClientRect(), currentTarget.getBoundingClientRect()]
      const box = { ...{ width: card.width, height: card.height }, x: card.left, y: card.top }
      const seen = { x: 0, y: 0, scale: 1 }
      const at = { ...box, x: box.x - board.left, y: box.y - board.top }
      const { x, y } = reveal(seen, at, screen.current)
      if (x || y) look((now) => ({ ...now, x: now.x + x, y: now.y + y }))
    },
  }
}
