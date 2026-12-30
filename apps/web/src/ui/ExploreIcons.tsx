import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

function Base({ size = 18, className = '', children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      {...rest}
    >
      {children}
    </svg>
  )
}

export function IconHome(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-5.5h3V21H18a1 1 0 0 0 1-1V9.5" />
    </Base>
  )
}

export function IconCompass(props: IconProps) {
  return (
    <Base {...props}>
      <circle cx="12" cy="12" r="9" />
      <polygon points="15.8 8.2 13.7 13.7 8.2 15.8 10.3 10.3 15.8 8.2" fill="currentColor" />
    </Base>
  )
}

export function IconSpark(props: IconProps) {
  return (
    <Base {...props}>
      <path
        d="M12 2.5 14.3 9.2 21 11.5l-6.7 2.3L12 20.5l-2.3-6.7L3 11.5l6.7-2.3L12 2.5Z"
        fill="currentColor"
        stroke="none"
      />
    </Base>
  )
}

export function IconSwipe(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="6" y="4" width="12" height="16" rx="2.5" />
      <path d="M3.5 7.5v9M20.5 7.5v9" />
    </Base>
  )
}

export function IconFriends(props: IconProps) {
  return (
    <Base {...props}>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5" />
      <circle cx="16.5" cy="9.5" r="2.3" />
      <path d="M16.5 14.5c2 0 3.7 1.1 4.2 3.5" />
    </Base>
  )
}

export function IconChat(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 3.5V16H6.5A2.5 2.5 0 0 1 4 13.5v-7Z" />
      <circle cx="9" cy="10" r="0.9" fill="currentColor" />
      <circle cx="12" cy="10" r="0.9" fill="currentColor" />
      <circle cx="15" cy="10" r="0.9" fill="currentColor" />
    </Base>
  )
}

export function IconTrophy(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
      <path d="M7 6H4.5a2 2 0 0 0 0 4H7M17 6h2.5a2 2 0 0 1 0 4H17" />
      <path d="M12 14v4M8.5 20h7" />
    </Base>
  )
}

export function IconDocs(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H15l4 4v12.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-15Z" />
      <path d="M14.5 3v4.5H19M8.5 11.5h7M8.5 15.5h5" />
    </Base>
  )
}

export function IconPlus(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M12 5v14M5 12h14" />
    </Base>
  )
}

export function IconCoin(props: IconProps) {
  return (
    <Base {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5v9M9.5 10c0-1.1 1.1-1.8 2.5-1.8s2.5.7 2.5 1.8-1 1.6-2.5 2-2.5.9-2.5 2 1.1 1.8 2.5 1.8 2.5-.7 2.5-1.8" />
    </Base>
  )
}

export function IconTrash(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5l1-12.5" />
      <path d="M10 11v5.5M14 11v5.5" />
    </Base>
  )
}

export function IconSend(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M20.5 3.5 10 14M20.5 3.5l-6.2 17-3.8-6.5-6.5-3.8 16.5-6.7Z" />
    </Base>
  )
}

export function IconPhone(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M6.5 4.5h3l1.3 3.8-1.9 1.6a11.5 11.5 0 0 0 5.2 5.2l1.6-1.9 3.8 1.3v3a1.8 1.8 0 0 1-1.9 1.8C10.1 19 5 13.9 4.7 6.4A1.8 1.8 0 0 1 6.5 4.5Z" />
    </Base>
  )
}

export function IconVolume(props: IconProps) {
  return (
    <Base {...props}>
      <polygon points="4.5 9.5 8.5 9.5 13.5 5.5 13.5 18.5 8.5 14.5 4.5 14.5" />
      <path d="M16.8 8.8a4.6 4.6 0 0 1 0 6.4M19.3 6.5a8 8 0 0 1 0 11" />
    </Base>
  )
}

export function IconChevron(props: IconProps & { direction?: 'left' | 'right' | 'down' }) {
  const { direction = 'right', ...rest } = props
  const d =
    direction === 'left'
      ? 'm14.5 6-6 6 6 6'
      : direction === 'down'
        ? 'm6 9.5 6 6 6-6'
        : 'm9.5 6 6 6-6 6'
  return (
    <Base {...rest}>
      <path d={d} />
    </Base>
  )
}

export function IconFilm(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
      <path d="M8 5v14M16 5v14M3.5 9.5H8M16 9.5h4.5M3.5 14.5H8M16 14.5h4.5" />
    </Base>
  )
}

export function IconGamepad(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="3" y="7" width="18" height="10" rx="4.5" />
      <path d="M8.5 10v4M6.5 12h4" />
      <circle cx="15.5" cy="11" r="0.9" fill="currentColor" />
      <circle cx="17.5" cy="13" r="0.9" fill="currentColor" />
    </Base>
  )
}

export function IconPanelRight(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <path d="M14.5 4.5v15" />
    </Base>
  )
}

export function IconSearch(props: IconProps) {
  return (
    <Base {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.2 4.2" />
    </Base>
  )
}

export function IconFolder(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M3.5 6.5A1.5 1.5 0 0 1 5 5h4.2l1.8 2H19a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5v-11Z" />
    </Base>
  )
}

export function IconDots(props: IconProps) {
  return (
    <Base {...props}>
      <circle cx="6" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="18" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </Base>
  )
}

export function IconFilter(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M4 6h16M7 12h10M10 18h4" />
    </Base>
  )
}

export function IconShuffle(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M16 4h4v4M4 20 20 4M16 20h4v-4M4 4l5.5 5.5M14.5 14.5 20 20" />
    </Base>
  )
}

export function IconHelp(props: IconProps) {
  return (
    <Base {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.2a2.6 2.6 0 0 1 5 .8c0 1.8-2.5 2-2.5 3.5" />
      <circle cx="12" cy="17" r="0.8" fill="currentColor" stroke="none" />
    </Base>
  )
}

export function IconBell(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M6 9a6 6 0 1 1 12 0c0 4.5 2 6 2 6H4s2-1.5 2-6" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </Base>
  )
}

export function IconHeart(props: IconProps & { filled?: boolean }) {
  const { filled = false, ...rest } = props
  return (
    <Base {...rest}>
      <path
        d="M12 20.3s-7-4.5-8.7-8.7A5.1 5.1 0 0 1 12 6.7a5.1 5.1 0 0 1 8.7 4.9c-1.7 4.2-8.7 8.7-8.7 8.7Z"
        fill={filled ? 'currentColor' : 'none'}
      />
    </Base>
  )
}

export function IconDice(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <circle cx="9" cy="9" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="9" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="9" cy="15" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="15" r="1" fill="currentColor" stroke="none" />
    </Base>
  )
}

export function IconX(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Base>
  )
}

export function IconBolt(props: IconProps) {
  return (
    <Base {...props}>
      <polygon points="13 2.5 4.5 13.5 11.5 13.5 10.5 21.5 19.5 10.5 12.5 10.5 13 2.5" />
    </Base>
  )
}

export function IconPanelLeft(props: IconProps & { collapsed?: boolean }) {
  const { collapsed = false, ...rest } = props
  return (
    <Base {...rest}>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <path d="M9 4v16" />
      {collapsed ? <path d="m13 10 2 2-2 2" /> : <path d="m15 10-2 2 2 2" />}
    </Base>
  )
}

export function IconMenu(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </Base>
  )
}

export function IconEyeOff(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z" />
      <circle cx="12" cy="12" r="2.5" />
    </Base>
  )
}

export function IconBook(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z" />
      <path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5a2.5 2.5 0 0 1 2.5 2V5.5Z" />
    </Base>
  )
}

export function IconPlay(props: IconProps) {
  return (
    <Base {...props}>
      <polygon points="7 5 19 12 7 19 7 5" fill="currentColor" stroke="none" />
    </Base>
  )
}

export function IconPause(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
      <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
    </Base>
  )
}

export function IconCheck(props: IconProps) {
  return (
    <Base {...props}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Base>
  )
}

export function IconArrowDown(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M12 5v14M6.5 13.5 12 19l5.5-5.5" />
    </Base>
  )
}
