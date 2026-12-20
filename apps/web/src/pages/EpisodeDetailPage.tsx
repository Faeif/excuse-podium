import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'wouter'
import { stages } from '../content.ts'
import { BgmPlayerCard } from '../sfx/BgmPlayerCard.tsx'
import { HybridBgmController } from '../sfx/bgmController.ts'
import { Button, Card, Pill, StageFrame } from '../ui/index.ts'

export function EpisodeDetailPage() {
  const { t } = useTranslation()
  const params = useParams<{ id: string }>()
  const stage = stages.find((s) => s.spec.id === params.id) ?? stages[0]

  const bgmSpec = useMemo(
    () => ({
      kind: 'preset' as const,
      assetId: 'lobby',
      title: `${stage?.text.title ?? t('app.name')} · ${t('pages.detail.studioLoopSuffix')}`,
      defaultVolume: 0.45,
    }),
    [stage?.text.title, t],
  )

  const [bgm] = useState(() => new HybridBgmController({ initialSpec: bgmSpec }))
  const [bgmSnap, setBgmSnap] = useState(() => bgm.getSnapshot())

  if (!stage) return null
  const bgId = stage.spec.backdrop as AssetId
  const bgUrl = hasAsset(bgId) ? assetUrl(bgId, 1536) : null

  return (
    <StageFrame>
      <div className="flex flex-col gap-6">
        <Link
          href="/episodes"
          className="font-display text-caption font-bold text-cream-dim hover:text-marquee"
        >
          {t('pages.detail.backToCatalog')}
        </Link>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Card variant="stage" className="overflow-hidden p-0">
              {bgUrl && (
                <img
                  src={bgUrl}
                  alt={stage.text.title}
                  className="aspect-video w-full object-cover"
                />
              )}
              <div className="p-4">
                <p className="font-display text-caption font-bold text-marquee">
                  {t('pages.detail.castHeading')}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {stage.spec.cast.map((member) => (
                    <Pill key={member.id} tone={member.role === 'lead' ? 'marquee' : 'ink'}>
                      {stage.text.cast[member.id]?.name ?? member.id}
                    </Pill>
                  ))}
                </div>
              </div>
            </Card>
          </div>

          <div className="flex flex-col gap-4 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone="marquee">{t('pages.detail.officialBadge')}</Pill>
              <Pill tone="saved">{t('pages.detail.multilingualBadge')}</Pill>
            </div>

            <h1 className="font-display text-display font-black italic text-cream">
              {stage.text.title}
            </h1>
            <p className="text-lead text-cream-dim">{stage.text.tagline}</p>

            {/* Primary CTAs + Anti-Spoiler Template Remix */}
            <div className="flex flex-wrap items-center gap-3">
              <Link href={`/room/R327/setup?stage=${stage.spec.id}`}>
                <Button variant="primary" size="lg">
                  {t('pages.detail.hostPartyCta')}
                </Button>
              </Link>
              <Link href={`/j/R327?fake=1&stage=${stage.spec.id}&phase=LIVE`}>
                <Button variant="saved" size="lg">
                  {t('pages.detail.soloLiveCta')}
                </Button>
              </Link>
              <Link href={`/create?remixOf=${stage.spec.id}`}>
                <Button variant="secondary" size="md">
                  {t('pages.detail.remixTemplateCta')}
                </Button>
              </Link>
            </div>

            {/* Khui AI-inspired BGM Mini Player Card */}
            <BgmPlayerCard
              spec={bgmSpec}
              coverUrl={bgUrl}
              isPlaying={bgmSnap.isPlaying}
              userVolume={bgmSnap.userVolume}
              isSilencedForRecord={bgmSnap.isSilencedForRecord}
              fellBackToPreset={bgmSnap.fellBackToPreset}
              onTogglePlay={() => setBgmSnap(bgm.togglePlay())}
              onVolumeChange={(vol) => setBgmSnap(bgm.setUserVolume(vol))}
            />

            {/* [GP-03] Teammate slot: add situation list, reviews, and match stats */}
          </div>
        </div>
      </div>
    </StageFrame>
  )
}
