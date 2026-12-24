import type { ReactNode } from 'react'

/** One line that opens to show the rest. */
export function Fold({
  title,
  isOpen,
  onToggle,
  children,
}: {
  title: ReactNode
  isOpen: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <div>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-sm text-left text-label text-cream-dim hover:text-cream focus-visible:outline-3 focus-visible:outline-cream"
      >
        {title}
        <span
          aria-hidden="true"
          className={`transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-90' : ''}`}
        >
          ›
        </span>
      </button>
      {isOpen && children}
    </div>
  )
}
