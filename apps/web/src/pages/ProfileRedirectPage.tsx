import type { CreatorPage as Creator } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Redirect, useParams } from 'wouter'
import { CreatorForm } from '../features/creators/CreatorForm.tsx'
import { fetchOwnCreator } from '../features/creators/creatorsApi.ts'
import { loginPath } from '../features/entry/returnPath.ts'
import { fetchCreatorByHandle } from '../features/social/socialApi.ts'
import { useSession } from '../lib/auth-client.ts'
import { HeroBones } from '../ui/Bones.tsx'
import { buttonClass, StageFrame } from '../ui/index.ts'
import { NotFoundPage } from './NotFoundPage.tsx'

/** `/me`: jump straight to the signed-in user's creator profile or let them claim their @handle in 1 step. */
export function MyProfilePage() {
  const { t } = useTranslation('create')
  const { data: session, isPending } = useSession()
  const [ownId, setOwnId] = useState<string | null | 'loading'>('loading')

  useEffect(() => {
    if (isPending) return
    if (!session?.user) {
      setOwnId(null)
      return
    }
    let active = true
    fetchOwnCreator()
      .then((own) => active && setOwnId(own?.id ?? null))
      .catch(() => active && setOwnId(null))
    return () => {
      active = false
    }
  }, [session?.user, isPending])

  if (isPending || ownId === 'loading') {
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

  if (ownId) return <Redirect to={`/c/${ownId}`} replace />

  return (
    <StageFrame>
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4 rounded-card border-2 border-marquee/40 bg-ink-soft p-6">
        <header className="flex flex-col gap-1">
          <h1 className="font-display text-display font-black text-cream italic">
            {t('creator.form.heading')}
          </h1>
          <p className="text-body text-cream-dim">{t('creator.form.hint')}</p>
        </header>
        <CreatorForm creator={null} onSaved={(saved) => setOwnId(saved.id)} />
      </div>
    </StageFrame>
  )
}

/** `/@:handle`: resolves a unique @username handle to the canonical CreatorProfile page. */
export function HandleProfilePage() {
  const { handle } = useParams<{ handle: string }>()
  const { t, i18n } = useTranslation('create')
  const locale = normalizeLocale(i18n.language)
  const [resolved, setResolved] = useState<Creator | 'loading' | 'missing'>('loading')

  useEffect(() => {
    if (!handle) {
      setResolved('missing')
      return
    }
    let active = true
    setResolved('loading')
    fetchCreatorByHandle(handle, locale).then(
      (page) => active && setResolved(page),
      () => active && setResolved('missing'),
    )
    return () => {
      active = false
    }
  }, [handle, locale])

  if (resolved === 'loading') {
    return (
      <StageFrame wide>
        <HeroBones label={t('creator.loading')} />
      </StageFrame>
    )
  }
  if (resolved === 'missing') return <NotFoundPage />
  return <Redirect to={`/c/${resolved.id}`} replace />
}
