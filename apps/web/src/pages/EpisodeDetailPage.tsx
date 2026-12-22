import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import type { PlayMode } from '@ep/contracts'
import { motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'wouter'
import {
  OpeningScenesPanel,
  pickLocale,
  RelationshipPanel,
  SupportingCastPanel,
} from '../components/StageLorePanels.tsx'
import { type StageView, stages } from '../content.ts'
import { CastAvatar, EpisodeBanner } from '../features/episodes/EpisodeCast.tsx'
import { ModePills } from '../features/episodes/ModePills.tsx'
import { RoomSetup } from '../features/room-setup/RoomSetup.tsx'
import { usePlayModes } from '../features/room-setup/usePlayModes.ts'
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
import { Button, buttonClass, Modal, Pill, StageFrame } from '../ui/index.ts'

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
          className="inline-flex min-h-11 items-center self-start font-display text-label font-bold text-cream-dim hover:text-marquee"
        >
          {t('pages.detail.backToCatalog')}
        </Link>

        <EpisodeHero stage={stage} />

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <CastPersonalities stage={stage} />

          <div className="flex flex-col gap-4 lg:col-span-7">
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

function EpisodeHero({ stage }: { stage: StageView }) {
  const { t } = useTranslation()
  const { modes } = usePlayModes()
  const [setupMode, setSetupMode] = useState<PlayMode | null>(null)
  const closeSetup = () => setSetupMode(null)

  return (
    <>
      <EpisodeBanner stage={stage} className="border-2 border-cream/15 shadow-float">
        <ModePills modes={modes} />
        <div>
          <h1 className="font-display text-display font-bold text-balance text-cream lg:text-hero">
            {stage.text.title}
          </h1>
          <p className="mt-2 text-lead text-cream-dim">{stage.text.tagline}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Pill>
            {t('episodes.situations', { ns: 'entry', count: stage.spec.situations.length })}
          </Pill>
          <Pill>{t('pages.detail.multilingualBadge')}</Pill>
        </div>
        <div className="flex w-full flex-wrap gap-3">
          <Button size="lg" className="max-sm:w-full" onClick={() => setSetupMode('party')}>
            {t('pages.detail.hostPartyCta')}
          </Button>
          {modes.includes('solo') && (
            <Button
              size="lg"
              variant="saved"
              className="max-sm:w-full"
              onClick={() => setSetupMode('solo')}
            >
              {t('pages.detail.soloLiveCta')}
            </Button>
          )}
          <Link
            href={`/create?remixOf=${stage.spec.id}`}
            className={`${buttonClass('ghost')} max-sm:w-full`}
          >
            {t('pages.detail.remixTemplateCta')}
          </Link>
        </div>
      </EpisodeBanner>

      <Modal open={setupMode !== null} onClose={closeSetup} title={t('pages.roomSetup.heading')}>
        <div className="max-h-[70dvh] overflow-y-auto">
          <RoomSetup initialStage={stage.spec.id} initialMode={setupMode ?? 'party'} />
        </div>
      </Modal>
    </>
  )
}

function CastPersonalities({ stage }: { stage: StageView }) {
  const { t } = useTranslation()
  return (
    <section className="lg:col-span-5">
      <h2 className="mb-4 font-display text-title font-bold text-cream">
        {t('pages.detail.castHeading')}
      </h2>
      <ul className="flex flex-col gap-3">
        {stage.spec.cast.map(({ id, asset, role }, index) => {
          const member = stage.text.cast[id]
          if (!member) return null
          return (
            <motion.li
              key={id}
              initial={{ x: -24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{
                type: 'spring',
                stiffness: 260,
                damping: 24,
                delay: 0.1 + index * 0.07,
              }}
              className="flex items-center gap-4 rounded-card border-2 border-ink-soft bg-ink-soft p-3"
            >
              <CastAvatar asset={asset} className="size-20 rounded-md" />
              <div className="min-w-0 flex-1">
                <p className="font-display text-lead font-bold text-cream">{member.name}</p>
                <p className="text-small text-cream-dim">
                  {t(`episodes.${role}`, { ns: 'entry' })}
                </p>
                <p className="mt-1.5 text-label text-cream">
                  {t('pages.detail.criterionLabel')}{' '}
                  <strong className="font-display text-marquee">{member.criterion}</strong>
                </p>
              </div>
            </motion.li>
          )
        })}
      </ul>
    </section>
  )
}
