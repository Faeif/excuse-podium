import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import { motion } from 'motion/react'
import { type ReactNode, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { play } from '../../../sfx/sfx.ts'
import { Button } from '../../../ui/Button.tsx'
import { AppIcon, type AppId } from './AppIcon.tsx'

const SIDE = 'absolute w-1 bg-linear-to-r from-cream/60 to-muted'

/** A phone the size of a real one: metal around it, glass on it, and hardly any battery. */
export function PhoneFrame({
  time,
  title,
  face,
  wallpaper,
  onBack,
  children,
}: {
  time: string
  /** The app that is open. Without one the phone shows its home or lock screen. */
  title?: string | undefined
  /** Who a chat is with. */
  face?: ReactNode
  /** A place, out of focus behind the home and the lock screen. */
  wallpaper?: string | undefined
  onBack?: (() => void) | undefined
  children: ReactNode
}) {
  const { t } = useTranslation('solo')
  return (
    <div
      data-phone
      // Safari on a tablet made this as thin as its rim when the width had to follow from the height.
      className="relative h-(--phone-tall) w-[min(calc(var(--phone-tall)*9/19.3),calc(100dvw-1.5rem))] [--phone-tall:min(82dvh,46rem)] rounded-device bg-linear-to-br from-cream/80 via-muted to-ink-soft p-press text-cream shadow-float"
    >
      <span aria-hidden="true" className={`${SIDE} top-[18%] -left-1 h-7 rounded-l-sm`} />
      <span aria-hidden="true" className={`${SIDE} top-[26%] -left-1 h-13 rounded-l-sm`} />
      <span aria-hidden="true" className={`${SIDE} top-[35%] -left-1 h-13 rounded-l-sm`} />
      <span aria-hidden="true" className={`${SIDE} top-[29%] -right-1 h-18 rounded-r-sm`} />
      <div className="size-full rounded-bezel bg-ink p-2">
        <div className="relative isolate flex size-full flex-col overflow-hidden rounded-glass bg-ink">
          {!title && <Wallpaper picture={wallpaper} />}
          <StatusBar time={time} label={t('phone.battery')} />
          {title && (
            <header className="relative flex min-h-12 shrink-0 items-center justify-center border-b border-cream/10 px-12 pb-1.5">
              {onBack && (
                <button
                  type="button"
                  aria-label={t('phone.back')}
                  onClick={() => {
                    play('tap')
                    onBack()
                  }}
                  className="absolute left-1.5 flex size-11 cursor-pointer items-center justify-center rounded-pill text-logic hover:bg-cream/10 focus-visible:outline-3 focus-visible:outline-cream"
                >
                  <svg viewBox="0 0 12 20" aria-hidden="true" className="h-5">
                    <path
                      d="M10 2 2 10l8 8"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              )}
              <span className="flex min-w-0 flex-col items-center">
                {face}
                <h3
                  className={`max-w-full truncate font-display font-bold ${face ? 'text-caption' : 'text-lead'}`}
                >
                  {title}
                </h3>
              </span>
            </header>
          )}
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
            {children}
          </div>
          <span
            aria-hidden="true"
            className="mx-auto my-2 h-1 w-28 shrink-0 rounded-pill bg-cream/80"
          />
        </div>
      </div>
    </div>
  )
}

function Wallpaper({ picture }: { picture: string | undefined }) {
  return (
    <span aria-hidden="true" className="absolute inset-0 -z-10">
      <span className="absolute inset-0 bg-linear-to-br from-drama via-logic to-ink" />
      {picture && hasAsset(picture) && (
        <img
          src={assetUrl(picture as AssetId, 768)}
          alt=""
          className="absolute inset-0 size-full scale-110 object-cover blur-[2px]"
        />
      )}
      <span className="absolute inset-0 bg-linear-to-b from-ink/35 via-transparent to-ink/60" />
    </span>
  )
}

function StatusBar({ time, label }: { time: string; label: string }) {
  return (
    <div className="relative flex h-12 shrink-0 items-center justify-between px-7 pt-1 font-display text-label font-bold">
      <span className="tabular-nums">{time}</span>
      <span
        aria-hidden="true"
        className="absolute top-2.5 left-1/2 flex h-7 w-24 -translate-x-1/2 items-center justify-end rounded-pill bg-black pr-2"
      >
        <span className="size-2.5 rounded-pill bg-[radial-gradient(circle_at_35%_35%,var(--color-logic),black_70%)]" />
      </span>
      <span role="img" aria-label={label} className="flex items-center gap-1.5">
        <svg viewBox="0 0 18 12" aria-hidden="true" className="h-3 fill-current">
          <rect y="8" width="3" height="4" rx="1" />
          <rect x="5" y="5" width="3" height="7" rx="1" />
          <rect x="10" y="2.5" width="3" height="9.5" rx="1" opacity=".35" />
          <rect x="15" width="3" height="12" rx="1" opacity=".35" />
        </svg>
        <span className="relative flex h-3.5 w-7 items-center justify-center overflow-hidden rounded-tail bg-cream/35 text-micro leading-none">
          <span className="absolute inset-y-0 left-0 w-1.5 bg-onair motion-safe:animate-pulse" />
          <span className="relative">3</span>
        </span>
      </span>
    </div>
  )
}

export interface App {
  id: AppId
  label: string
  count: number
}

/** The home screen: what happened last in a widget, and the apps in a dock of glass. */
export function PhoneHome({
  owner,
  apps,
  widget,
  onOpen,
}: {
  owner: string
  apps: readonly App[]
  widget?: ReactNode
  onOpen: (id: AppId) => void
}) {
  const docked = apps.slice(0, 4)
  const others = apps.slice(4)
  const row = (list: readonly App[], hasNames: boolean) =>
    list.map(({ id, label, count }, index) => (
      <motion.li
        key={id}
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 20, delay: 0.12 + index * 0.04 }}
      >
        <button
          type="button"
          aria-label={count > 0 ? `${label} ${count}` : label}
          onClick={() => {
            play('tap')
            onOpen(id)
          }}
          className="group flex w-full cursor-pointer flex-col items-center gap-1 rounded-md text-caption font-bold [text-shadow:0_1px_3px_rgb(0_0_0/0.7)] focus-visible:outline-3 focus-visible:outline-cream"
        >
          <span className="relative block aspect-square w-full max-w-15 transition-transform duration-fast group-hover:brightness-110 group-active:scale-90 group-active:brightness-75">
            <AppIcon id={id} />
            {count > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-5.5 min-w-5.5 items-center justify-center rounded-pill bg-onair px-1 font-display text-caption text-cream tabular-nums [text-shadow:none] motion-safe:animate-peek">
                {count}
              </span>
            )}
          </span>
          {hasNames && <span className="max-w-full truncate leading-tight">{label}</span>}
        </button>
      </motion.li>
    ))
  return (
    <div className="flex flex-1 flex-col gap-4 px-4 pt-3">
      <p className="sr-only">{owner}</p>
      {widget}
      {others.length > 0 && (
        <ul className="grid grid-cols-4 gap-x-3 gap-y-4">{row(others, true)}</ul>
      )}
      <ul className="mt-auto mb-1 grid grid-cols-4 gap-3 rounded-dock bg-cream/20 p-3 ring-1 ring-cream/20 backdrop-blur-xl">
        {row(docked, true)}
      </ul>
    </div>
  )
}

/** A card on the home screen that already says something before any app is opened. */
export function Widget({
  title,
  picture,
  children,
}: {
  title: string
  picture?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex min-h-28 items-stretch gap-3 overflow-hidden rounded-widget bg-ink/45 p-3.5 ring-1 ring-cream/20 backdrop-blur-xl">
      <div className="flex min-w-0 flex-1 flex-col">
        <h4 className="font-display text-caption font-bold text-marquee">{title}</h4>
        {children}
      </div>
      {picture}
    </section>
  )
}

/** Holds a phone in front of whatever is on screen. */
export function PhoneOverlay({
  label,
  onClose,
  children,
}: {
  label: string
  onClose: () => void
  children: ReactNode
}) {
  const { t } = useTranslation('solo')
  return (
    <section
      aria-label={label}
      className="fixed inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-ink/85 p-3"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      <motion.div
        initial={{ y: '60%', rotate: 8 }}
        animate={{ y: 0, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 24 }}
        className="relative"
      >
        {children}
      </motion.div>
      <Button size="sm" variant="secondary" className="relative" onClick={onClose}>
        {t('phone.putAway')}
      </Button>
    </section>
  )
}

/** The same, over the whole page and with everything behind it out of reach. */
export function PhoneDialog(props: { label: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  return (
    <dialog
      ref={dialog}
      aria-label={props.label}
      onClose={props.onClose}
      className="m-0 h-dvh max-h-none w-dvw max-w-none bg-transparent"
    >
      <PhoneOverlay {...props} onClose={() => dialog.current?.close()} />
    </dialog>
  )
}
