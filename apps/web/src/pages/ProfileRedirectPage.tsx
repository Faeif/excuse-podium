import type { OwnCreator } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Redirect, useLocation, useParams } from 'wouter'
import { CreatorForm } from '../features/creators/CreatorForm.tsx'
import { fetchOwnCreator } from '../features/creators/creatorsApi.ts'
import { loginPath } from '../features/entry/returnPath.ts'
import { useSession } from '../lib/auth-client.ts'
import { HeroBones } from '../ui/Bones.tsx'
import { buttonClass, StageFrame } from '../ui/index.ts'
import { CreatorPage } from './CreatorPage.tsx'

/**
 * `/me`: zero-friction privacy-safe auto-provision + immediate redirect to canonical `/@handle`.
 * Users get their own profile URL immediately (never leaking email prefix!) and can claim a custom handle for free.
 */
export function MyProfilePage() {
  const { t } = useTranslation('create')
  const { data: session, isPending } = useSession()
  const [own, setOwn] = useState<OwnCreator | 'loading'>('loading')

  useEffect(() => {
    if (isPending) return
    if (!session?.user) {
      setOwn(null)
      return
    }
    let active = true
    fetchOwnCreator({ ensure: true })
      .then((res) => active && setOwn(res))
      .catch(() => active && setOwn(null))
    return () => {
      active = false
    }
  }, [session?.user, isPending])

  if (isPending || own === 'loading') {
    return (
      <StageFrame>
        <HeroBones label={t('creator.loading')} />
      </StageFrame>
    )
  }

  if (!session?.user) {
    return (
      <StageFrame>
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <p className="font-display text-title font-black text-cream">
            {t('creator.form.heading')}
          </p>
          <Link href={loginPath('/me')} className={buttonClass('primary', 'lg')}>
            {t('home.signIn', { ns: 'entry' })}
          </Link>
        </div>
      </StageFrame>
    )
  }

  if (own?.handle) return <Redirect to={`/@${own.handle}`} replace />
  if (own?.id) return <Redirect to={`/c/${own.id}`} replace />

  return (
    <StageFrame>
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4 rounded-card border-2 border-marquee/40 bg-ink-soft p-6">
        <header className="flex flex-col gap-1">
          <h1 className="font-display text-display font-black text-cream italic">
            {t('creator.form.heading')}
          </h1>
          <p className="text-body text-cream-dim">{t('creator.form.hint')}</p>
        </header>
        <CreatorForm creator={null} onSaved={(saved) => setOwn(saved)} />
      </div>
    </StageFrame>
  )
}

/** `/@:handle`: renders CreatorPage directly so the canonical `/@handle` URL stays cleanly in the address bar! */
export function HandleProfilePage() {
  const params = useParams<Record<string, string | undefined>>()
  const [location] = useLocation()
  const matched =
    params.handle ?? params[0] ?? location.match(/^\/@([a-z0-9._-]+)\/?$/i)?.[1] ?? undefined
  return <CreatorPage handleParam={matched} />
}
