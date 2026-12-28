import { type CSSProperties, type KeyboardEvent, type ReactNode, useId, useRef } from 'react'
import { Tick } from './Choice.tsx'

interface PickerProps<T extends string> {
  label: string
  value: T
  options: readonly { value: T; label: string; picture?: ReactNode }[]
  onPick: (value: T) => void
}

const LIST_HEIGHT = 320
const GAP = 8
const row =
  'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-3 py-1.5 text-left font-body text-body text-cream focus-visible:outline-3 focus-visible:outline-marquee'

/** One of many. The list opens under the button, or from the bottom edge on a phone. */
export function Picker<T extends string>({ label, value, options, onPick }: PickerProps<T>) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const current = options.find((option) => option.value === value)

  const place = () => {
    const box = button.current?.getBoundingClientRect()
    if (!box || !list.current) return
    const top = Math.max(GAP, Math.min(box.bottom + GAP, window.innerHeight - LIST_HEIGHT - GAP))
    for (const [name, size] of Object.entries({ x: box.left, y: top, w: box.width })) {
      list.current.style.setProperty(`--${name}`, `${size}px`)
    }
  }
  const close = () => {
    list.current?.hidePopover()
    // Safari never focuses a clicked button, so by itself it would not go back there.
    button.current?.focus()
  }
  const pick = (next: T) => {
    close()
    if (next !== value) onPick(next)
  }
  return (
    <div className="min-w-0 flex-1">
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-haspopup="dialog"
        aria-label={`${label}: ${current?.label ?? ''}`}
        className={`${row} border-2 border-cream/20 bg-ink hover:border-cream/50`}
      >
        {current?.picture}
        <span className="min-w-0 flex-1 truncate">{current?.label}</span>
        <span aria-hidden="true" className="text-cream-dim">
          ▾
        </span>
      </button>
      <div
        ref={list}
        id={id}
        popover="auto"
        role="dialog"
        aria-label={label}
        style={{ '--list': `${LIST_HEIGHT}px` } as CSSProperties}
        onBeforeToggle={(event) => event.newState === 'open' && place()}
        onToggle={(event) => {
          if (event.newState !== 'open') return
          list.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus()
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return moveFocus(event)
          event.preventDefault()
          close()
        }}
        className="fixed inset-auto m-0 overflow-y-auto border-3 border-cream/20 bg-ink-soft p-2 text-cream shadow-float backdrop:bg-ink/60 max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[70dvh] max-md:w-full max-md:rounded-t-card max-md:pb-6 md:top-(--y) md:left-(--x) md:max-h-(--list) md:w-(--w) md:rounded-card md:backdrop:bg-transparent"
      >
        <p aria-hidden="true" className="px-3 py-2 font-display text-label font-bold md:hidden">
          {label}
        </p>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            onClick={() => pick(option.value)}
            className={`${row} hover:bg-ink aria-pressed:bg-marquee aria-pressed:text-ink`}
          >
            {option.picture}
            <span className="min-w-0 flex-1">{option.label}</span>
            {option.value === value && <Tick />}
          </button>
        ))}
      </div>
    </div>
  )
}

function moveFocus(event: KeyboardEvent<HTMLElement>) {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
  if (!step) return
  event.preventDefault()
  const items = [...event.currentTarget.querySelectorAll('button')]
  const at = items.indexOf(document.activeElement as HTMLButtonElement)
  items[(at + step + items.length) % items.length]?.focus()
}
