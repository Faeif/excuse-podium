import { LOGO_PATHS, type LogoId } from './logoPaths.ts'
import type { Maker } from './makers.ts'

/** Decoration next to the name it belongs to. */
export function Logo({ id, className = 'size-5' }: { id: LogoId; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fillRule="evenodd"
      className={`shrink-0 fill-current ${className}`}
    >
      {LOGO_PATHS[id].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

export function MakerLogo({ maker, className = 'size-5' }: { maker: Maker; className?: string }) {
  if (maker.logo) return <Logo id={maker.logo} className={className} />
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-sm bg-cream/15 font-display text-micro font-black uppercase ${className}`}
    >
      {maker.name.charAt(0)}
    </span>
  )
}
