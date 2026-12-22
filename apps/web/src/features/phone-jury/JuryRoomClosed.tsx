import { useTranslation } from 'react-i18next'
import { useLocation } from 'wouter'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Sticker } from '../../ui/Sticker.tsx'

export function JuryRoomClosed() {
  const { t } = useTranslation('phone')
  const [, setLocation] = useLocation()

  return (
    <Card variant="stage" className="flex flex-col items-center gap-4 py-6 text-center">
      <Sticker id="sticker.lock" size="lg" />
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-title font-black text-marquee">
          {t('jury.closed.title')}
        </h1>
        <p className="text-small text-cream-dim">{t('jury.closed.subtitle')}</p>
      </div>
      <Button size="lg" variant="primary" onClick={() => setLocation('/episodes')}>
        {t('jury.closed.backHome')}
      </Button>
    </Card>
  )
}
