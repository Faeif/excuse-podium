import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

const stroke = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
})

export function IconSparkles({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
      <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z" />
    </svg>
  )
}

export function IconBolt({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />
    </svg>
  )
}

export function IconMapBranch({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <circle cx="12" cy="5" r="2.2" />
      <circle cx="6.5" cy="18.5" r="2.2" />
      <circle cx="17.5" cy="18.5" r="2.2" />
      <path d="M12 7.2v3.3c0 1.4-5.5 1.4-5.5 3.8v2" />
      <path d="M12 10.5c0 1.4 5.5 1.4 5.5 3.8v2" />
    </svg>
  )
}

export function IconPalette({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H12a2 2 0 0 1-2-2c0-1.1.9-2 2-2h4a5 5 0 0 0 5-5 4 4 0 0 0-9-4z" />
      <circle cx="7.5" cy="10.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="10.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function IconSliders({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M4 6h16M4 12h16M4 18h16" />
      <circle cx="9" cy="6" r="2" fill="currentColor" />
      <circle cx="15" cy="12" r="2" fill="currentColor" />
      <circle cx="10" cy="18" r="2" fill="currentColor" />
    </svg>
  )
}

export function IconUpload({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M12 15V4" />
      <path d="M7.5 8.5L12 4l4.5 4.5" />
      <path d="M4 16.5v2A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-2" />
    </svg>
  )
}

export function IconImage({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="M21 15l-4.5-4.5L7 20" />
    </svg>
  )
}

export function IconMusic({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="17.5" cy="16" r="2.5" />
    </svg>
  )
}

export function IconPhoneFrame({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
      <path d="M10.5 18.5h3" />
    </svg>
  )
}

export function IconDesktopFrame({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <rect x="2.5" y="4" width="19" height="13" rx="2" />
      <path d="M8.5 20h7M12 17v3" />
    </svg>
  )
}

export function IconBookOpen({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H12v16H4.5A2.5 2.5 0 0 0 2 21V5.5z" />
      <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H12v16h7.5A2.5 2.5 0 0 1 22 21V5.5z" />
    </svg>
  )
}

export function IconMessageCircle({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M20 11.5a8 8 0 0 1-11.7 7.1L4 20l1.4-4.3A8 8 0 1 1 20 11.5z" />
    </svg>
  )
}

export function IconFilm({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" />
    </svg>
  )
}

export function IconCube({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M12 2.5L20 7v10l-8 4.5L4 17V7l8-4.5z" />
      <path d="M12 12l8-5M12 12L4 7M12 12v9.5" />
    </svg>
  )
}

export function IconCrosshair({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
    </svg>
  )
}

export function IconHelpCircle({ size = 15, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.6-2.4 2.1-2.4 3.6" />
      <circle cx="12" cy="17" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function IconList({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M8 6h13M8 12h13M8 18h13" />
      <circle cx="4" cy="6" r="1" fill="currentColor" stroke="none" />
      <circle cx="4" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="4" cy="18" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function IconWand({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M15 4l5 5-11 11H4v-5L15 4z" />
      <path d="M12.5 6.5l5 5" />
    </svg>
  )
}

export function IconUsers({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 19.5a6.5 6.5 0 0 1 13 0" />
      <circle cx="17" cy="9.5" r="2.5" />
      <path d="M17 14.5a4.5 4.5 0 0 1 4.5 4.5" />
    </svg>
  )
}

export function IconRefresh({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M20 11a8 8 0 1 0 2 5.3" />
      <path d="M20 4v7h-7" />
    </svg>
  )
}

export function IconImport({ size = 18, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M12 3v12" />
      <path d="M7.5 10.5L12 15l4.5-4.5" />
      <path d="M4 17v2a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-2" />
    </svg>
  )
}

export function IconCoin({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v10M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4" />
    </svg>
  )
}

export function IconPlus({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export function IconFolder({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M3 7a2 2 0 0 1 2-2h4.2l2 2H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
    </svg>
  )
}

export function IconLock({ size = 14, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
    </svg>
  )
}

export function IconUndo({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </svg>
  )
}

export function IconRedo({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M15 14l5-5-5-5" />
      <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
    </svg>
  )
}

export function IconEraser({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M18 19H9l-5.5-5.5a2 2 0 0 1 0-2.8l7.2-7.2a2 2 0 0 1 2.8 0l6.3 6.3a2 2 0 0 1 0 2.8L13.5 19" />
      <path d="M8.5 8.5l7 7" />
    </svg>
  )
}

export function IconPanelLeft({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
    </svg>
  )
}

export function IconPanelRight({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M15 4v16" />
    </svg>
  )
}

export function IconExpand({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
    </svg>
  )
}

export function IconX({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  )
}

export function IconSmartphone({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
      <path d="M10.5 18.5h3" />
    </svg>
  )
}

export function IconMonitor({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <rect x="2.5" y="4" width="19" height="13" rx="2" />
      <path d="M8.5 20.5h7M12 17v3.5" />
    </svg>
  )
}

export function IconCheck({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  )
}

export function IconVolumeOn({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M11 5L6 9H3v6h3l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  )
}

export function IconVolumeOff({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M11 5L6 9H3v6h3l5 4V5z" />
      <path d="M22 9l-6 6M16 9l6 6" />
    </svg>
  )
}

export function IconSend({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M22 2L11 13" />
      <path d="M22 2l-7 20-4-9-9-4 20-7z" />
    </svg>
  )
}

export function IconFlag({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M5 3v18" />
      <path d="M5 4h11l-2.5 4.5L16 13H5" />
    </svg>
  )
}

export function IconPin({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M12 17v5" />
      <path d="M9 11V4h6v7l2.5 3.5H6.5L9 11z" />
    </svg>
  )
}

export function IconHeart({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M12 20.5s-7.5-4.7-9.2-9.2C1.6 8 3.6 4.5 7 4.5c2 0 3.6 1.1 5 2.7 1.4-1.6 3-2.7 5-2.7 3.4 0 5.4 3.5 4.2 6.8-1.7 4.5-9.2 9.2-9.2 9.2z" />
    </svg>
  )
}

export function IconFlame({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M12 3c.5 3-2 4.5-2 7.5a3 3 0 0 0 6 0c0-1.5-.8-3-1.5-4 2.5 1 4.5 3.8 4.5 7a7 7 0 1 1-14 0c0-4.2 3.2-7.5 7-10.5z" />
    </svg>
  )
}

export function IconStage({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <rect x="2.5" y="4" width="19" height="13" rx="2" />
      <circle cx="9" cy="10" r="2" />
      <circle cx="15.5" cy="9.5" r="1.75" />
      <path d="M6 17l1.5-2.5h3L12 17M13 17l1.2-2h2.6L18 17" />
      <path d="M6 20h12" />
    </svg>
  )
}

export function IconGift({ size = 16, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8" />
      <path d="M12 8v13" />
      <path d="M12 8H8.5a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8z" />
      <path d="M12 8h3.5a2.5 2.5 0 0 0 0-5C13 3 12 8 12 8z" />
    </svg>
  )
}

export function IconShare({ size = 14, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
    </svg>
  )
}

export function IconCopy({ size = 14, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )
}

export function IconPlay({ size = 14, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <polygon points="6 4 20 12 6 20 6 4" />
    </svg>
  )
}

export function IconExternal({ size = 14, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M14 3h7v7" />
      <path d="M10 14L21 3" />
      <path d="M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6" />
    </svg>
  )
}

export function IconTrash({ size = 14, ...props }: IconProps) {
  return (
    <svg aria-hidden="true" {...stroke(size)} {...props}>
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    </svg>
  )
}
