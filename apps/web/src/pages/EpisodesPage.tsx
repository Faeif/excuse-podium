import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { stages } from '../content.ts'
import { Button, Card, Pill, StageFrame } from '../ui/index.ts'

export function EpisodesPage() {
  const { t } = useTranslation()

  return (
    <StageFrame>
      <div className="flex flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Pill tone="marquee">{t('pages.episodes.badge')}</Pill>
            <h1 className="mt-2 font-display text-display font-black italic text-cream">
              {t('pages.episodes.heading')}
            </h1>
            <p className="mt-1 text-body text-cream-dim">{t('pages.episodes.subtitle')}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            {import.meta.env.DEV && (
              <>
                <Link href="/room/R327?fake=1">
                  <Button variant="secondary" size="sm">
                    {t('pages.episodes.previewHost')}
                  </Button>
                </Link>
                <Link href="/j/R327?fake=1">
                  <Button variant="secondary" size="sm">
                    {t('pages.episodes.previewPhone')}
                  </Button>
                </Link>
              </>
            )}
            <Link href="/create">
              <Button variant="primary" size="sm">
                {t('pages.episodes.createNew')}
              </Button>
            </Link>
          </div>
        </header>

        {/* [GP-03] Teammate slot: add search bar, genre filter pills, and My Episodes tab */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stages.map((stage) => {
            const bgId = stage.spec.backdrop as AssetId
            const thumb = hasAsset(bgId) ? assetUrl(bgId, 768) : null
            return (
              <Link key={stage.spec.id} href={`/episodes/${stage.spec.id}`}>
                <Card
                  variant="stage"
                  className="group flex h-full cursor-pointer flex-col overflow-hidden p-0 transition-transform duration-fast ease-pop hover:-translate-y-1"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-ink">
                    {thumb && (
                      <img
                        src={thumb}
                        alt={stage.text.title}
                        className="h-full w-full object-cover transition-transform duration-normal group-hover:scale-105"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-transparent to-transparent" />
                    <div className="absolute bottom-3 left-3 flex flex-wrap gap-1.5">
                      <Pill tone="marquee">{t('pages.episodes.officialBadge')}</Pill>
                      <Pill tone="ink">
                        {t('pages.episodes.castCount', { count: stage.spec.cast.length })}
                      </Pill>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-2 p-4">
                    <div>
                      <h2 className="font-display text-title font-extrabold text-cream">
                        {stage.text.title}
                      </h2>
                      <p className="mt-1 text-small text-cream-dim">{stage.text.tagline}</p>
                    </div>
                    <p className="font-display text-caption font-bold text-marquee">
                      {t('pages.episodes.cardCta')}
                    </p>
                  </div>
                </Card>
              </Link>
            )
          })}
        </div>
      </div>
    </StageFrame>
  )
}
