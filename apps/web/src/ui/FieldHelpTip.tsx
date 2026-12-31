import { useId, useState } from 'react'
import { IconHelpCircle } from './StudioIcons.tsx'

/**
 * Calm Frontia-style contextual '?' help popover.
 * Keeps dense studio forms visually uncluttered while making every concept self-documenting.
 */
export function FieldHelpTip({
  text,
  example,
  align = 'left',
}: {
  text: string
  example?: string | undefined
  align?: 'left' | 'right' | 'center'
}) {
  const [open, setOpen] = useState(false)
  const tipId = useId()
  const pos =
    align === 'right' ? 'right-0' : align === 'center' ? 'left-1/2 -translate-x-1/2' : 'left-0'

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={text}
        aria-describedby={open ? tipId : undefined}
        aria-expanded={open}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
        onBlur={() => setOpen(false)}
        className="inline-flex size-5 cursor-pointer items-center justify-center rounded-pill text-cream/45 transition-colors hover:bg-cream/[0.08] hover:text-cream focus-visible:outline-2 focus-visible:outline-cream"
      >
        <IconHelpCircle size={14} />
      </button>
      {open && (
        <span
          id={tipId}
          role="tooltip"
          className={`pointer-events-none absolute top-full z-40 mt-2 w-64 rounded-md border border-cream/15 bg-ink-soft p-3 text-left text-caption leading-relaxed text-cream/90 shadow-float ${pos}`}
        >
          <span className="block">{text}</span>
          {example && (
            <span className="mt-1.5 block rounded-sm bg-ink/80 px-2 py-1 font-mono text-micro text-cream/70">
              {example}
            </span>
          )}
        </span>
      )}
    </span>
  )
}
