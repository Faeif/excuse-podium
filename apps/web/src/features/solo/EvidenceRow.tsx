import type { HeldItem } from '@ep/contracts'
import { playSound } from '../../sfx/sfx.ts'
import { ItemPicture } from '../../stage/ThingPicture.tsx'

/** What the player has found. The one picked goes along with what they say or write. */
export function EvidenceRow({
  label,
  things,
  shown,
  onShow,
}: {
  label: string
  things: readonly HeldItem[]
  shown: string | undefined
  onShow: (id: string | undefined) => void
}) {
  return (
    <fieldset className="flex min-w-0 items-center gap-2">
      <legend className="float-left shrink-0 font-display text-caption font-bold text-cream-dim">
        {label}
      </legend>
      <div className="flex min-w-0 gap-2 overflow-x-auto p-1">
        {things.map((thing) => (
          <button
            key={thing.id}
            type="button"
            aria-pressed={shown === thing.id}
            onClick={() => {
              playSound({ id: 'paper', power: 'soft' })
              onShow(shown === thing.id ? undefined : thing.id)
            }}
            className="flex h-12 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border-2 border-cream/20 bg-ink-soft py-1 pr-2 pl-1 font-display text-caption font-bold text-cream hover:border-cream focus-visible:outline-3 focus-visible:outline-cream transition-transform motion-safe:aria-pressed:-translate-y-1 motion-safe:aria-pressed:-rotate-3 aria-pressed:border-marquee aria-pressed:bg-marquee aria-pressed:text-ink"
          >
            <ItemPicture asset={thing.asset} className="h-9 w-10 shrink-0 rounded-sm bg-cream" />
            {thing.name}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
