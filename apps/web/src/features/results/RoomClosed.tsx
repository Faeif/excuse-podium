import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { buttonClass } from '../../ui/Button.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { StageShell } from '../showtime/BroadcastChrome.tsx'

export function RoomClosed({ stageTitle }: { stageTitle?: string }) {
  const { t } = useTranslation('host')
  return (
    <StageShell stageTitle={stageTitle} showBackdrop>
      <div className="flex flex-col items-center gap-5 text-center">
        <Sticker id="sticker.party" size="lg" className="size-32!" />
        <h1 className="font-display text-hero font-black text-balance italic text-cream">
          {t('closed.title')}
        </h1>
        <p className="max-w-2xl text-lead text-cream-dim">{t('closed.subtitle')}</p>
        <Link href="/episodes" className={buttonClass('primary', 'lg')}>
          {t('closed.cta')}
        </Link>
      </div>
    </StageShell>
  )
}
