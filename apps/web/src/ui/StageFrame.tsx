import { assetUrl } from '@ep/assets'
import type { ReactNode } from 'react'
import { Link, useLocation } from 'wouter'

export interface StageFrameProps {
  children: ReactNode
  fullBleed?: boolean
  hideNav?: boolean
}

const NAV_ITEMS = [
  { href: '/episodes', label: 'เลือกตอน' },
  { href: '/create', label: 'สร้างตอน' },
  { href: '/settings', label: 'ตั้งค่า' },
] as const

export function StageFrame({ children, fullBleed = false, hideNav = false }: StageFrameProps) {
  const [location] = useLocation()

  return (
    <div className="flex min-h-dvh w-full flex-col bg-ink text-cream">
      {!hideNav && (
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b-2 border-ink-soft bg-ink/95 px-5 py-3 backdrop-blur-sm">
          <Link
            href="/"
            className="font-display text-title font-black italic tracking-tight text-marquee"
          >
            EXCUSE PODIUM
          </Link>

          <nav
            aria-label="Primary Navigation"
            className="flex items-center gap-1 rounded-pill border-2 border-ink-soft bg-ink-soft p-1"
          >
            {NAV_ITEMS.map((item) => {
              const active = location === item.href || location.startsWith(`${item.href}/`)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`min-h-11 rounded-pill px-4 py-2 font-display text-label font-extrabold transition-colors ${
                    active ? 'bg-cream text-ink' : 'text-cream-dim hover:text-cream'
                  }`}
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>

          <Link
            href="/settings"
            className="flex min-h-11 items-center gap-2 rounded-pill border-2 border-ink-soft bg-ink-soft px-3 py-1.5 font-display text-caption font-bold text-cream hover:border-marquee"
          >
            <span>โฮสต์</span>
            <img
              src={assetUrl('avatar.f1-creator', 256)}
              alt="โปรไฟล์โฮสต์"
              className="size-8 rounded-pill border-2 border-marquee object-cover"
            />
          </Link>
        </header>
      )}

      <main className={fullBleed ? 'flex flex-1 flex-col' : 'mx-auto w-full max-w-6xl flex-1 p-5'}>
        {children}
      </main>
    </div>
  )
}
