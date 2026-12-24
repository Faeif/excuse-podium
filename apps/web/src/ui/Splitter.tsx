import type { KeyboardEvent, PointerEvent } from 'react'

const STEP = 24

interface SplitterProps {
  label: string
  /** Which way it is dragged. */
  axis: 'x' | 'y'
  /** How large the part after it is. */
  value: number
  min: number
  max: number
  usual: number
  onChange: (next: number) => void
}

/** The edge between two parts of a screen. Drag it, or use the arrow keys; twice resets it. */
export function Splitter({ label, axis, value, min, max, usual, onChange }: SplitterProps) {
  const set = (next: number) => onChange(Math.round(Math.min(max, Math.max(min, next))))
  const pull = (event: PointerEvent<HTMLElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    set(value - (axis === 'x' ? event.movementX : event.movementY))
  }
  const press = (event: KeyboardEvent) => {
    const by = { ArrowLeft: STEP, ArrowUp: STEP, ArrowRight: -STEP, ArrowDown: -STEP }[event.key]
    if (!by) return
    event.preventDefault()
    // These keys also step through the lines of the story.
    event.stopPropagation()
    set(value + by)
  }
  return (
    // biome-ignore lint/a11y/useSemanticElements: a rule cannot be dragged
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={pull}
      onDoubleClick={() => set(usual)}
      onKeyDown={press}
      className={`group relative z-20 shrink-0 touch-none bg-cream/10 outline-none transition-colors hover:bg-marquee focus-visible:bg-marquee active:bg-marquee max-lg:hidden ${axis === 'x' ? 'w-1 cursor-col-resize' : 'h-1 cursor-row-resize'}`}
    >
      <span
        className={`absolute ${axis === 'x' ? '-inset-x-1.5 inset-y-0' : 'inset-x-0 -inset-y-1.5'}`}
      />
    </div>
  )
}
