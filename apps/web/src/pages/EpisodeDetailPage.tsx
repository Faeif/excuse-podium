import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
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
import { type StageView, stagesIn } from '../content.ts'
import { CatalogStandingBar } from '../features/creators/StandingBar.tsx'
import { castPortrait, EpisodeBanner } from '../features/episodes/EpisodeCast.tsx'
import { ModePills } from '../features/episodes/ModePills.tsx'
import { RoomSetup } from '../features/room-setup/RoomSetup.tsx'
import { usePlayModes } from '../features/room-setup/usePlayModes.ts'
import { PartList } from '../features/solo/PartList.tsx'
import { SoloPlayLinks } from '../features/solo/SoloPlayLinks.tsx'
import { readSoloSave, SOLO_ENDINGS } from '../features/solo/soloSave.ts'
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
import { Input } from '../ui/Field.tsx'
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
  const stage = stagesIn(i18n.language).find((s) => s.spec.id === params.id)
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
      <div className="flex flex-col gap-8">
        <Link
          href="/episodes"
          className="inline-flex min-h-11 items-center self-start font-display text-label font-bold text-cream-dim hover:text-marquee"
        >
          {t('pages.detail.backToCatalog')}
        </Link>

        <EpisodeHero stage={stage} />
        <PartList storyId={stage.spec.id} />
        <CatalogStandingBar story={stage.spec.id} here={`/episodes/${stage.spec.id}`} />

        <CastPersonalities stage={stage} />
        <SituationList stage={stage} />

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div className="flex flex-col gap-4">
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

            <label htmlFor="episode-player-name" className="flex flex-col gap-1.5">
              <span className="font-display text-label font-extrabold text-marquee">
                {t('pages.detail.nameLabel')}
              </span>
              <Input
                id="episode-player-name"
                value={playerName}
                maxLength={PLAYER_NAME_MAX_CHARS}
                placeholder={t('pages.detail.namePlaceholder')}
                onChange={(e) => {
                  setPlayerName(e.target.value)
                  savePlayerName(e.target.value)
                }}
              />
              <span className="text-micro text-cream-dim">{t('pages.detail.nameHint')}</span>
            </label>
          </div>
          <div className="flex flex-col gap-4">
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
  const [setupOpen, setSetupOpen] = useState(false)
  const [{ endings }] = useState(() => readSoloSave(stage.spec.id))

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
          {endings.length > 0 && (
            <Pill tone="marquee">
              {t('found', {
                ns: 'solo',
                found: Math.min(endings.length, SOLO_ENDINGS),
                total: SOLO_ENDINGS,
              })}
            </Pill>
          )}
        </div>
        <div className="flex w-full flex-wrap gap-3">
          {modes.includes('solo') && <SoloPlayLinks storyId={stage.spec.id} />}
          <Button
            size="lg"
            variant={modes.includes('solo') ? 'secondary' : 'primary'}
            className="max-sm:w-full"
            onClick={() => setSetupOpen(true)}
          >
            {t('pages.detail.hostPartyCta')}
          </Button>
          <Link
            href={`/create/new?from=${stage.spec.id}`}
            className={`${buttonClass('ghost')} max-sm:w-full`}
          >
            {t('pages.detail.remixTemplateCta')}
          </Link>
        </div>
      </EpisodeBanner>

      <Modal
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        title={t('pages.roomSetup.heading')}
      >
        <div className="max-h-[70dvh] overflow-y-auto">
          <RoomSetup stageFixed initialStage={stage.spec.id} />
        </div>
      </Modal>
    </>
  )
}

const CAST_TONE = [
  { art: 'bg-logic', shadow: 'shadow-offset-logic' },
  { art: 'bg-chaos', shadow: 'shadow-offset-chaos' },
  { art: 'bg-drama', shadow: 'shadow-offset-drama' },
] as const

function CastPersonalities({ stage }: { stage: StageView }) {
  const { t } = useTranslation()
  return (
    <section>
      <h2 className="mb-4 font-display text-title font-bold text-cream">
        {t('pages.detail.castHeading')}
      </h2>
      <ul className="grid gap-5 md:grid-cols-3">
        {stage.spec.cast.map(({ id, asset, role }, index) => {
          const member = stage.text.cast[id]
          const art = castPortrait(asset, 512)
          const tone = CAST_TONE[index % CAST_TONE.length] ?? CAST_TONE[0]
          if (!member) return null
          return (
            <motion.li
              key={id}
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 24, delay: index * 0.07 }}
              className={`flex overflow-hidden rounded-card border-3 border-ink bg-cream text-ink md:flex-col ${tone.shadow}`}
            >
              <div className={`w-2/5 shrink-0 overflow-hidden md:h-52 md:w-full ${tone.art}`}>
                {art && (
                  <img
                    src={art}
                    alt=""
                    width={512}
                    height={512}
                    loading="lazy"
                    className="size-full origin-top scale-125 object-cover object-top md:scale-100 md:object-contain md:object-bottom"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1 p-4">
                <h3 className="font-display text-lead font-black">{member.name}</h3>
                <p className="text-label text-muted-on-cream">
                  {t(`episodes.${role}`, { ns: 'entry' })}
                </p>
                <p className="mt-2 text-body">
                  {t('pages.detail.criterionLabel')}{' '}
                  <strong className="font-display">{member.criterion}</strong>
                </p>
              </div>
            </motion.li>
          )
        })}
      </ul>
    </section>
  )
}

function SituationList({ stage }: { stage: StageView }) {
  const { t } = useTranslation()
  return (
    <section>
      <h2 className="mb-4 font-display text-title font-bold text-cream">
        {t('pages.detail.situationsHeading', { count: stage.spec.situations.length })}
      </h2>
      <ol className="grid gap-3 sm:grid-cols-2">
        {stage.spec.situations.map((id, index) => (
          <li
            key={id}
            className="flex items-center gap-4 rounded-card border-2 border-cream/15 bg-ink-soft px-4 py-3"
          >
            <span
              aria-hidden="true"
              className="font-display text-display font-black text-marquee italic"
            >
              {index + 1}
            </span>
            <span className="text-body text-cream">{stage.text.situations[id]}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
