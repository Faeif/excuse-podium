// Source of truth: Purist file nSgh3a2g9BXGY7rS, tokens --color-stage-* plus values measured on the V2 · Sitcom Stage frames.
export const color = {
  ink: '#14110F',
  'ink-soft': '#2A2420',
  cream: '#FFF6E5',
  'cream-dim': '#C9BFB3',
  'cream-warm': '#FFE7C2',
  paper: '#FFFFFF',
  muted: '#8A7F74',
  'muted-on-cream': '#5E554B',
  onair: '#FF3B30',
  marquee: '#FFD23F',
  logic: '#4C7BF3',
  chaos: '#F08A0C',
  drama: '#EC4899',
  saved: '#19B37D',
  spot: 'rgba(255, 226, 160, 0.55)',
} as const

export const font = {
  display: "'Kanit', 'IBM Plex Sans Thai', sans-serif",
  body: "'IBM Plex Sans Thai', 'Kanit', sans-serif",
  mono: "ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace",
} as const

export const text = {
  micro: ['11px', '14px'],
  caption: ['12px', '16px'],
  small: ['13px', '18px'],
  label: ['14px', '20px'],
  body: ['15px', '22px'],
  lead: ['17px', '24px'],
  title: ['22px', '28px'],
  heading: ['28px', '32px'],
  display: ['34px', '40px'],
  hero: ['56px', '60px'],
  mega: ['64px', '64px'],
} as const satisfies Record<string, readonly [size: string, lineHeight: string]>

export const tracking = {
  normal: '0em',
  tight: '-0.02em',
  tighter: '-0.04em',
  wide: '0.08em',
  wider: '0.12em',
} as const

export const radius = {
  sm: '8px',
  md: '14px',
  card: '18px',
  lg: '22px',
  pill: '999px',
} as const

export const offset = {
  sm: '3px 3px 0',
  md: '5px 5px 0',
  lg: '8px 8px 0',
} as const

export const shadow = {
  stage: `6px 6px 0 ${color.ink}`,
  float: '0 12px 32px rgba(0, 0, 0, 0.45)',
  'offset-onair': `${offset.sm} ${color.onair}`,
  'offset-marquee': `${offset.sm} ${color.marquee}`,
  'offset-logic': `${offset.md} ${color.logic}`,
  'offset-chaos': `${offset.md} ${color.chaos}`,
  'offset-drama': `${offset.md} ${color.drama}`,
  'offset-saved': `${offset.md} ${color.saved}`,
} as const

/** Named spacing steps outside Tailwind's 4px scale; `press` = how far a sticker button sinks (matches offset.sm). */
export const space = { press: '3px' } as const

export const motion = {
  fast: '150ms',
  normal: '300ms',
  'ease-pop': 'cubic-bezier(0.34, 1.56, 0.64, 1)',
} as const

export type ColorToken = keyof typeof color

/** Fixed design viewport of the host/projector big screen; phone views use fluid responsive layouts. */
export const viewport = { width: 1440, height: 900 } as const
