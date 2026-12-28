import type { ReactNode } from 'react'

export type AppId = 'chats' | 'photos' | 'calls' | 'notes' | 'map' | 'claims' | 'me' | 'bag'

const LINE = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 4,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

/** Every app is drawn to the edge, in our own hand: none of them is anybody's real logo. */
const APPS: Record<AppId, { back: string; ink: string; picture: ReactNode }> = {
  // A speech bubble whose nose grows.
  chats: {
    back: 'bg-ink from-saved to-saved/55',
    ink: 'text-saved',
    picture: (
      <>
        <path
          fill="var(--color-paper)"
          d="M31 14c12 0 20 7 20 17 0 9-8 17-20 17-3 0-5 0-8-1l-9 5 2-9c-4-3-6-7-6-12 0-10 9-17 21-17Z"
        />
        <circle cx="24" cy="28" r="2.6" fill="var(--color-ink)" />
        <circle cx="36" cy="28" r="2.6" fill="var(--color-ink)" />
        <path d="M30 33h27" stroke="var(--color-chaos)" strokeWidth="5" strokeLinecap="round" />
        <path d="M25 40c3 2 7 2 10 0" {...LINE} stroke="var(--color-ink)" strokeWidth="2.5" />
      </>
    ),
  },
  // A photo nobody should have taken.
  photos: {
    back: 'from-cream to-cream-warm',
    ink: 'text-ink',
    picture: (
      <>
        <g transform="rotate(-9 32 32)">
          <rect x="13" y="11" width="38" height="43" rx="3" fill="var(--color-paper)" />
          <rect
            x="13"
            y="11"
            width="38"
            height="43"
            rx="3"
            {...LINE}
            strokeWidth="1.5"
            opacity=".25"
          />
          <rect x="17" y="15" width="30" height="29" fill="var(--color-logic)" />
          <path d="M17 44c2-10 8-14 15-14s13 4 15 14Z" fill="var(--color-drama)" />
          <circle cx="32" cy="26" r="8" fill="var(--color-marquee)" />
          <circle cx="29" cy="25" r="1.4" />
          <circle cx="35" cy="25" r="1.4" />
          <circle cx="32" cy="30" r="2" />
        </g>
      </>
    ),
  },
  // Calls straight from head to head.
  calls: {
    back: 'bg-paper from-drama/80 to-logic',
    ink: 'text-paper',
    picture: (
      <>
        <path
          fill="var(--color-paper)"
          d="M20 13c3-2 6 0 7 3l2 6c1 2 0 4-2 5l-3 2c2 5 6 9 11 11l2-3c1-2 3-3 5-2l6 2c3 1 5 4 3 7-2 4-6 6-10 6C26 49 14 37 14 23c0-4 2-8 6-10Z"
        />
        <path d="M37 21a9 9 0 0 1 7 7M39 12a18 18 0 0 1 14 14" {...LINE} />
      </>
    ),
  },
  notes: {
    back: 'from-paper to-cream',
    ink: 'text-muted-on-cream',
    picture: (
      <>
        <rect width="64" height="17" fill="var(--color-marquee)" />
        <path d="M0 17h64" stroke="var(--color-chaos)" strokeWidth="1.5" strokeDasharray="2 3" />
        <path d="M12 29h40M12 39h40M12 49h22" {...LINE} strokeWidth="2.5" opacity=".45" />
        <path d="m41 52 12-14 4 4-12 13-5 1Z" fill="var(--color-onair)" />
      </>
    ),
  },
  map: {
    back: 'bg-cream from-saved/45 to-saved/70',
    ink: 'text-paper',
    picture: (
      <>
        <path d="M-2 44 28 26l14 12 26-20" {...LINE} strokeWidth="9" />
        <path d="M20-2v24M46 38v28" {...LINE} strokeWidth="6" opacity=".8" />
        <path
          d="M33 10c7 0 12 5 12 12 0 8-12 21-12 21S21 30 21 22c0-7 5-12 12-12Z"
          fill="var(--color-onair)"
        />
        <text
          x="33"
          y="28"
          textAnchor="middle"
          fontSize="16"
          fontWeight="900"
          fill="var(--color-paper)"
        >
          ?
        </text>
      </>
    ),
  },
  claims: {
    back: 'from-chaos to-onair',
    ink: 'text-paper',
    picture: (
      <>
        <rect x="14" y="15" width="36" height="38" rx="4" fill="var(--color-paper)" />
        <rect x="24" y="10" width="16" height="9" rx="3" fill="var(--color-ink)" />
        <path
          d="m20 29 3 3 5-6M20 42l3 3 5-6"
          {...LINE}
          stroke="var(--color-saved)"
          strokeWidth="3"
        />
        <path d="M33 30h11M33 43h11" {...LINE} stroke="var(--color-muted)" strokeWidth="3" />
      </>
    ),
  },
  me: {
    back: 'from-muted to-ink-soft',
    ink: 'text-paper',
    picture: (
      <>
        <circle cx="32" cy="25" r="11" fill="var(--color-cream)" />
        <path d="M10 60c1-14 10-21 22-21s21 7 22 21Z" fill="var(--color-cream)" />
        <path d="M22 25h20" stroke="var(--color-ink)" strokeWidth="6" />
      </>
    ),
  },
  bag: {
    back: 'bg-ink from-chaos/60 to-chaos/30',
    ink: 'text-marquee',
    picture: (
      <>
        <path d="M23 21c0-13 18-13 18 0" {...LINE} />
        <path d="M13 21h38l3 31a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4Z" fill="var(--color-marquee)" />
        <path d="M11 33c13 7 29 7 42 0" {...LINE} stroke="var(--color-chaos)" strokeWidth="3" />
        <rect x="28" y="33" width="8" height="9" rx="2" fill="var(--color-ink)" />
      </>
    ),
  },
}

/** An app icon that fills its corners, with the soft light real ones have. */
export function AppIcon({ id, className = 'size-full' }: { id: AppId; className?: string }) {
  const { back, ink, picture } = APPS[id]
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={`block overflow-hidden rounded-icon bg-linear-to-b ${back} ${ink} shadow-icon ${className}`}
    >
      {picture}
    </svg>
  )
}
