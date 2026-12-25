import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Sticker } from '../../ui/Sticker.tsx'

/**
 * One device is both the big screen and the phone. A small screen shows whichever matters now,
 * a wide one shows them side by side.
 */
export function ApartFrame({
  stage,
  isActing,
  hasControls,
  isSoundOn,
  onToggleSound,
  children,
}: {
  stage: ReactNode
  /** The player has something to do, so on a small screen the stage makes room for it. */
  isActing: boolean
  /** There is something to press while watching, such as a vote. */
  hasControls: boolean
  isSoundOn: boolean
  onToggleSound: () => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-dvh flex-col bg-ink text-cream lg:grid lg:h-dvh lg:grid-cols-[minmax(0,1fr)_27rem]">
      <section
        data-own-stage
        className={`relative flex-col overflow-hidden contain-layout lg:flex lg:h-dvh lg:overflow-y-auto ${isActing ? 'hidden' : 'flex'} ${hasControls ? 'min-h-[56dvh]' : 'min-h-[84dvh]'}`}
      >
        {stage}
        <button
          type="button"
          aria-label={t(isSoundOn ? 'preview.mute' : 'preview.unmute')}
          onClick={onToggleSound}
          className={`absolute top-1/2 right-0 z-40 flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-l-pill border-2 border-r-0 focus-visible:outline-3 focus-visible:outline-cream ${isSoundOn ? 'border-ink-soft bg-ink/80' : 'border-marquee bg-marquee'}`}
        >
          <Sticker id="sticker.megaphone" size="sm" />
        </button>
      </section>
      <div className="min-w-0 flex-1 lg:h-dvh lg:overflow-y-auto lg:border-l-2 lg:border-ink-soft">
        {children}
      </div>
    </div>
  )
}
