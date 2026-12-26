/** Reusable TV-finale backdrop: spinning sunburst rays, halftone grain, and spotlight halo. */
export function ChampionBackdrop({
  focus = 'right',
}: {
  /** Aligns the main sunburst origin behind the champion artwork. */
  focus?: 'right' | 'center'
}) {
  const originClass =
    focus === 'right'
      ? '-right-32 -bottom-32 h-[160%] aspect-square'
      : 'left-1/2 top-1/2 h-[180%] aspect-square -translate-x-1/2 -translate-y-1/2'
  const haloClass =
    focus === 'right'
      ? '-right-6 bottom-0 size-80 lg:size-96'
      : 'left-1/2 top-1/2 size-64 -translate-x-1/2 -translate-y-1/2'

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      <div
        className={`absolute rounded-pill bg-sunburst opacity-30 motion-reduce:animate-none animate-sunburst ${originClass}`}
      />
      <div className="absolute inset-0 bg-halftone opacity-10" />
      <div
        className={`absolute rounded-pill border-4 border-paper/45 bg-paper/35 blur-xs ${haloClass}`}
      />
      <div className="absolute inset-2 rounded-md border-2 border-dashed border-ink/20" />
    </div>
  )
}
