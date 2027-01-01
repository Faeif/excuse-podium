import { useEffect, useId, useRef, useState } from 'react'
import { IconCheck } from './StudioIcons.tsx'

export interface ObsidianSelectOption<T extends string = string> {
  value: T
  label: string
  hint?: string | undefined
}

/**
 * Custom Accessible Obsidian Dropdown (Zero Native Browser `<select>` Chrome):
 * - Matches Frontia Studio's dark frosted popover aesthetics.
 * - Supports keyboard Escape, outside-click dismissal, checkmark indicator, and compact toolbar sizing.
 */
export function ObsidianSelect<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder = 'Select...',
  compact = false,
  className = '',
}: {
  value: T
  options: readonly ObsidianSelectOption<T>[]
  onChange: (value: T) => void
  ariaLabel?: string | undefined
  placeholder?: string | undefined
  compact?: boolean | undefined
  className?: string | undefined
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const active = options.find((o) => o.value === value)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-cream/[0.12] bg-cream/[0.06] text-left text-cream transition-colors hover:border-cream/25 focus-visible:border-marquee focus-visible:outline-none ${
          compact ? 'h-8 px-2.5 text-micro' : 'min-h-9 px-3 py-1.5 text-caption'
        }`}
      >
        <span className="min-w-0 truncate">{active?.label ?? placeholder}</span>
        <svg
          aria-hidden="true"
          width={12}
          height={12}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`shrink-0 text-cream/55 transition-transform ${open ? 'rotate-180' : ''}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div
          id={listId}
          role="listbox"
          className="absolute right-0 left-0 z-50 mt-1 max-h-60 min-w-44 overflow-y-auto rounded-card border border-cream/[0.15] bg-ink-soft/98 p-1 shadow-float backdrop-blur-md [scrollbar-width:thin]"
        >
          {options.map((opt) => {
            const selected = opt.value === value
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(opt.value)
                  setOpen(false)
                }}
                className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 text-left transition-colors ${
                  selected
                    ? 'bg-marquee/20 font-semibold text-marquee'
                    : 'text-cream/85 hover:bg-cream/[0.08] hover:text-cream'
                }`}
              >
                <span className="min-w-0 flex-1 truncate text-caption">
                  {opt.label}
                  {opt.hint && (
                    <span className="block truncate text-micro font-normal text-cream/45">
                      {opt.hint}
                    </span>
                  )}
                </span>
                {selected && <IconCheck size={13} className="shrink-0 text-marquee" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
