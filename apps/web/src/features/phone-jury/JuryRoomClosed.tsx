import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { buttonClass } from '../../ui/Button.tsx'
import { PhonePoster } from '../../ui/PhonePoster.tsx'
import { Sticker } from '../../ui/Sticker.tsx'

export function JuryRoomClosed() {
  const { t } = useTranslation('phone')
  return (
    <div className="flex flex-col gap-6">
      <PhonePoster
        tone="drama"
        art={<Sticker id="sticker.party" size="lg" className="size-28!" />}
        title={t('jury.closed.title')}
      >
        <p className="text-body">{t('jury.closed.subtitle')}</p>
      </PhonePoster>
      <Link href="/episodes" className={`${buttonClass('primary', 'lg')} w-full`}>
        {t('jury.closed.backHome')}
      </Link>
    </div>
  )
}
