import { assetUrl } from '@ep/assets'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { signOut, useSession } from '../../lib/auth-client.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { loginPath } from '../entry/returnPath.ts'

const CARD =
  'flex flex-wrap items-center justify-between gap-4 rounded-card border-3 border-ink bg-ink-soft p-4 shadow-offset-marquee'

export function ProfileCard() {
  const { t } = useTranslation('settings')
  const [, navigate] = useLocation()
  const { data: session } = useSession()

  if (!session?.user) {
    return (
      <div className={CARD}>
        <div>
          <p className="font-display text-lead font-bold text-marquee">{t('account.guestTitle')}</p>
          <p className="text-body text-cream-dim">{t('account.guestDesc')}</p>
        </div>
        <Link href={loginPath('/settings')} className={buttonClass('primary')}>
          {t('account.signInCta')}
        </Link>
      </div>
    )
  }

  const { name, email, image } = session.user
  return (
    <div className={CARD}>
      <div className="flex min-w-0 items-center gap-3">
        <img
          src={image || assetUrl('avatar.f1-creator', 256)}
          alt=""
          className="size-14 shrink-0 rounded-md border-2 border-marquee object-cover"
        />
        <div className="min-w-0">
          <p className="truncate font-display text-lead font-extrabold text-cream">{name}</p>
          <p className="truncate text-small text-cream-dim">{email}</p>
        </div>
      </div>
      <Button variant="secondary" onClick={() => void signOut().then(() => navigate('/'))}>
        {t('account.signOutCta')}
      </Button>
    </div>
  )
}
