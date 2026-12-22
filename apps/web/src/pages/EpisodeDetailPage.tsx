import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'wouter'
import {
  OpeningScenesPanel,
  pickLocale,
  RelationshipPanel,
  SupportingCastPanel,
} from '../components/StageLorePanels.tsx'
import { stages } from '../content.ts'
import { EpisodeFacts } from '../features/episodes/EpisodeFacts.tsx'
import { RoomSetup } from '../features/room-setup/RoomSetup.tsx'
import {
  PLAYER_NAME_MAX_CHARS,
  readSavedPlayerName,
  type StageLore,
  StageLoreResponse,
  savePlayerName,
} from '../lib/storyFormat.ts'
import { BgmPlayerCard } from '../sfx/BgmPlayerCard.tsx'
import { HybridBgmController } from '../sfx/bgmController.ts'
import { createWebAudioPresetBgmDriver, resolveStageBgmTrack } from '../sfx/webAudioBgmDriver.ts'
import { Button, Card, Pill, StageFrame } from '../ui/index.ts'
import { Modal } from '../ui/Modal.tsx'

const LORE_TIMEOUT_MS = 6_000

type LoreState =
  { status: 'loading' } | { status: 'ready'; lore: StageLore } | { status: 'offline' }

function useStageLore(stageId: string | undefined): LoreState {
  const [state, setState] = useState<LoreState>({ status: 'loading' })
  useEffect(() => {
    if (!stageId) return
    let active = true
    setState({ status: 'loading' })
    fetch(`/api/stages/${encodeURIComponent(stageId)}/lore`, {
      signal: AbortSignal.timeout(LORE_TIMEOUT_MS),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`lore ${res.status}`)
        const { lore } = StageLoreResponse.parse(await res.json())
        if (active) setState({ status: 'ready', lore })
      })
      .catch(() => {
        if (active) setState({ status: 'offline' })
      })
    return () => {
      active = false
    }
  }, [stageId])
  return state
}

export function EpisodeDetailPage() {
  const { t, i18n } = useTranslation()
  const params = useParams<{ id: string }>()
  const stage = stages.find((s) => s.spec.id === params.id)
  const [setupOpen, setSetupOpen] = useState(false)
  const loreState = useStageLore(stage?.spec.id)
  const lore = loreState.status === 'ready' ? loreState.lore : null
  const [playerName, setPlayerName] = useState(readSavedPlayerName)

  const bgmSpec = useMemo(
    () => ({
      kind: 'preset' as const,
      assetId: resolveStageBgmTrack(stage?.spec.id),
      title: lore
        ? pickLocale(i18n.language, lore.bgmTitleTh, lore.bgmTitleEn)
        : `${stage?.text.title ?? t('app.name')} · ${t('pages.detail.studioLoopSuffix')}`,
      defaultVolume: lore ? lore.bgmDefaultVolume / 100 : 0.45,
    }),
    [lore, i18n.language, stage?.spec.id, stage?.text.title, t],
  )

  const [bgm] = useState(
    () =>
      new HybridBgmController({
        initialSpec: bgmSpec,
        drivers: { preset: createWebAudioPresetBgmDriver() },
      }),
  )
  const [bgmSnap, setBgmSnap] = useState(() => bgm.getSnapshot())

  useEffect(() => {
    let active = true
    void bgm.loadSpec(bgmSpec).then((snap) => {
      if (active) setBgmSnap(snap)
    })
    return () => {
      active = false
    }
  }, [bgm, bgmSpec])

  useEffect(() => () => bgm.dispose(), [bgm])

  if (!stage)
    return (
      <StageFrame>
        <h1>{t('episodes.notFound', { ns: 'entry' })}</h1>
        <Link href="/episodes">{t('pages.detail.backToCatalog')}</Link>
      </StageFrame>
    )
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
                  <EpisodeFacts stage={stage} />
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
              <Button onClick={() => setSetupOpen(true)}>{t('pages.detail.hostPartyCta')}</Button>
              <Modal
                open={setupOpen}
                onClose={() => setSetupOpen(false)}
                title={t('pages.roomSetup.heading')}
              >
                <div className="max-h-[70dvh] overflow-y-auto">
                  <RoomSetup initialStage={stage.spec.id} />
                </div>
              </Modal>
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

            <label className="flex flex-col gap-1.5">
              <span className="font-display text-label font-extrabold text-marquee">
                {t('pages.detail.nameLabel')}
              </span>
              <input
                value={playerName}
                maxLength={PLAYER_NAME_MAX_CHARS}
                placeholder={t('pages.detail.namePlaceholder')}
                onChange={(e) => {
                  setPlayerName(e.target.value)
                  savePlayerName(e.target.value)
                }}
                className="min-h-11 rounded-md border-2 border-ink-soft bg-ink-soft px-3 py-2 font-display text-label font-bold text-cream placeholder:text-cream-dim focus-visible:border-marquee focus-visible:outline-none"
              />
              <span className="text-micro text-cream-dim">{t('pages.detail.nameHint')}</span>
            </label>

            {loreState.status === 'offline' && (
              <p
                role="status"
                className="rounded-md border-2 border-ink-soft px-3 py-2 text-small text-cream-dim"
              >
                {t('pages.detail.loreOffline')}
              </p>
            )}

            {lore && (
              <>
                <OpeningScenesPanel scenes={lore.openingScenes} playerName={playerName} />
                <RelationshipPanel relationship={lore.relationship} />
                <SupportingCastPanel cast={lore.supportingCast} />
              </>
            )}
          </div>
        </div>
      </div>
    </StageFrame>
  )
}
