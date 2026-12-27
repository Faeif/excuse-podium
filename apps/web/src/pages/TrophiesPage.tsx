import { assetUrl, hasAsset } from '@ep/assets'
import type { TrophyItem } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { loginPath } from '../features/entry/returnPath.ts'
import { fetchTrophies } from '../features/solo/extrasApi.ts'
import { storyPath } from '../features/solo/storyPath.ts'
import { keepThaiWords } from '../lib/thaiWrap.ts'
import { RowBones } from '../ui/Bones.tsx'
import { Button, buttonClass } from '../ui/Button.tsx'
import { Pill } from '../ui/Pill.tsx'
import { StageFrame } from '../ui/StageFrame.tsx'
import { Sticker } from '../ui/Sticker.tsx'

type ShelfState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'failed' }
  | { status: 'ready'; trophies: TrophyItem[]; total: number }

const TONE_BADGE = {
  good: 'saved',
  funny: 'marquee',
  bad: 'onair',
  secret: 'drama',
} as const

export function TrophiesPage() {
  const { t, i18n } = useTranslation('solo')
  const locale = normalizeLocale(i18n.language)
  const [state, setState] = useState<ShelfState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt retries fetch
  useEffect(() => {
    let active = true
    setState({ status: 'loading' })
    fetchTrophies(locale).then(
      (res) => {
        if (!active) return
        if (res === 'signedOut') setState({ status: 'signedOut' })
        else setState({ status: 'ready', trophies: res.trophies, total: res.total })
      },
      () => active && setState({ status: 'failed' }),
    )
    return () => {
      active = false
    }
  }, [locale, attempt])

  return (
    <StageFrame wide>
      <div className="flex flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Sticker id="sticker.trophy" size="md" />
              <h1 className="font-display text-display font-black text-cream italic">
                {t('keepsake.title')}
              </h1>
              {state.status === 'ready' && (
                <Pill tone="marquee">{t('keepsake.count', { count: state.total })}</Pill>
              )}
            </div>
            <p className="max-w-2xl text-body text-cream-dim">{t('keepsake.subtitle')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/inbox" className={buttonClass('secondary')}>
              {t('inbox.nav')}
            </Link>
            <Link href="/episodes" className={buttonClass('primary')}>
              {t('keepsake.emptyCta')}
            </Link>
          </div>
        </header>

        {state.status === 'loading' && (
          <RowBones
            label={t('loading')}
            count={6}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          />
        )}

        {state.status === 'signedOut' && (
          <div className="flex flex-col items-center gap-4 rounded-card border-3 border-dashed border-cream/25 px-6 py-14 text-center">
            <Sticker id="sticker.trophy" size="lg" />
            <p className="max-w-md text-lead text-cream-dim">{t('keepsake.signIn')}</p>
            <Link href={loginPath('/trophies')} className={buttonClass('primary', 'lg')}>
              {t('keepsake.signInCta')}
            </Link>
          </div>
        )}

        {state.status === 'failed' && (
          <div role="alert" className="flex flex-col items-center gap-4 py-12 text-center">
            <p className="text-lead text-onair">{t('failed')}</p>
            <Button onClick={() => setAttempt((n) => n + 1)}>{t('retry')}</Button>
          </div>
        )}

        {state.status === 'ready' && state.trophies.length === 0 && (
          <div className="flex flex-col items-center gap-4 rounded-card border-3 border-dashed border-cream/25 px-6 py-14 text-center">
            <Sticker id="sticker.trophy" size="lg" />
            <p className="max-w-md text-lead text-cream-dim">{t('keepsake.empty')}</p>
            <Link href="/episodes" className={buttonClass('primary', 'lg')}>
              {t('keepsake.emptyCta')}
            </Link>
          </div>
        )}

        {state.status === 'ready' && state.trophies.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {state.trophies.map((item) => (
              <li
                key={`${item.story}:${item.endingId}`}
                className="flex flex-col gap-3 rounded-card border-3 border-cream/15 bg-ink-soft p-4 shadow-stage"
              >
                <div className="flex items-center gap-4">
                  <div className="flex size-20 shrink-0 items-center justify-center rounded-md border-2 border-cream/15 bg-ink p-2">
                    {hasAsset(item.asset) ? (
                      <img
                        src={assetUrl(item.asset, 160)}
                        alt={item.name}
                        className="max-h-16 max-w-16 object-contain"
                      />
                    ) : (
                      <Sticker id="sticker.trophy" size="md" />
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap gap-1.5">
                      <Pill tone={TONE_BADGE[item.tone]}>{t(`ending.${item.tone}`)}</Pill>
                      {item.isCreatorStory && <Pill>{t('keepsake.creatorStory')}</Pill>}
                    </div>
                    <h2 className="font-display text-lead font-black text-cream">
                      {keepThaiWords(item.name)}
                    </h2>
                    <p className="truncate text-small text-cream-dim">
                      {keepThaiWords(item.storyTitle)}
                    </p>
                  </div>
                </div>
                <div className="mt-auto flex items-center justify-between gap-2 border-t border-cream/10 pt-3">
                  <span className="truncate text-caption text-cream-dim">
                    {keepThaiWords(item.endingTitle)}
                  </span>
                  <Link
                    href={item.isCreatorStory ? `/s/${item.story}` : storyPath(item.story)}
                    className={buttonClass('secondary', 'sm')}
                  >
                    {t('keepsake.playAgain')}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </StageFrame>
  )
}
