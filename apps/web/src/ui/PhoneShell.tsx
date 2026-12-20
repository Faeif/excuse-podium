import type { ReactNode } from 'react'

export interface PhoneShellProps {
  header?: ReactNode
  footer?: ReactNode
  children: ReactNode
  className?: string
}

export function PhoneShell({ header, footer, children, className = '' }: PhoneShellProps) {
  return (
    <div className="flex min-h-[100dvh] w-full justify-center bg-ink text-cream">
      <div
        className={['flex min-h-[100dvh] w-full max-w-[390px] flex-col bg-ink', className]
          .filter(Boolean)
          .join(' ')}
      >
        {header && <header className="shrink-0 px-4 pt-4 pb-2">{header}</header>}
        <main className="flex flex-1 flex-col gap-4 px-4 py-3">{children}</main>
        {footer && <footer className="shrink-0 px-4 pt-2 pb-4">{footer}</footer>}
      </div>
    </div>
  )
}
