import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import { motion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { type StageView, stages } from '../content.ts'
import { CatalogBrowser } from '../features/catalog/CatalogBrowser.tsx'
import { MadeShelf } from '../features/community/MadeShelf.tsx'
import { CastAvatar, castPortrait, EpisodeBanner } from '../features/episodes/EpisodeCast.tsx'
import { ModePills } from '../features/episodes/ModePills.tsx'
import { RoomSetup } from '../features/room-setup/RoomSetup.tsx'
import { usePlayModes } from '../features/room-setup/usePlayModes.ts'
import { Button, buttonClass, Modal, Pill, StageFrame } from '../ui/index.ts'

const MotionLink = motion.create(Link)

export function EpisodesPage() {
  const { t } = useTranslation()
  const [featured, ...others] = stages

  return (
    <StageFrame>
      <div className="flex flex-col gap-8 max-sm:gap-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-title font-bold text-balance text-cream sm:text-display">
              {t('pages.episodes.heading')}
            </h1>
            <p className="mt-1 text-body text-cream-dim max-sm:hidden">
              {t('pages.episodes.subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 max-sm:hidden">
            {import.meta.env.DEV && (
              <Link href="/preview" className="inline-flex min-h-11 items-center underline">
                {t('pages.episodes.previewHost')}
              </Link>
            )}
            <Link href="/episodes/mine" className={buttonClass('secondary')}>
              {t('mine.heading', { ns: 'create' })}
            </Link>
            <Link href="/create" className={buttonClass('secondary')}>
              {t('pages.episodes.createNew')}
            </Link>
          </div>
        </header>

        {featured && <Spotlight stage={featured} />}

        <section>
          <h2 className="mb-4 font-display text-title font-bold text-cream">
            {t('pages.episodes.moreHeading')}
          </h2>
          <div className="grid gap-5 max-sm:-mx-4 max-sm:snap-x max-sm:auto-cols-[44%] max-sm:grid-flow-col max-sm:gap-3 max-sm:overflow-x-auto max-sm:scroll-px-4 max-sm:px-4 max-sm:py-2 sm:grid-cols-2 lg:grid-cols-4">
            {others.map((stage) => (
              <EpisodeCard key={stage.spec.id} stage={stage} />
            ))}
          </div>
        </section>

        <MadeShelf />

        <CatalogBrowser />
      </div>
    </StageFrame>
  )
}

function Spotlight({ stage }: { stage: StageView }) {
  const { t } = useTranslation()
  const { modes } = usePlayModes()
  const [setupOpen, setSetupOpen] = useState(false)

  return (
    <>
      <EpisodeBanner stage={stage} className="border-3 border-marquee shadow-offset-onair">
        <ModePills modes={modes} />
        <div>
          <h2 className="font-display text-display font-bold text-balance text-cream">
            {stage.text.title}
          </h2>
          <p className="mt-1 text-lead text-cream-dim">{stage.text.tagline}</p>
        </div>
        <div className="max-sm:hidden">
          <CastSummary stage={stage} />
        </div>
        <div className="flex w-full gap-3">
          <Button size="lg" className="max-sm:flex-1" onClick={() => setSetupOpen(true)}>
            {t('pages.detail.hostPartyCta')}
          </Button>
          <Link href={`/episodes/${stage.spec.id}`} className={buttonClass('secondary', 'lg')}>
            {t('pages.episodes.detailsCta')}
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

function EpisodeCard({ stage }: { stage: StageView }) {
  const { t } = useTranslation()
  const backdrop = stage.spec.backdrop as AssetId
  const lead = stage.spec.cast.find(({ role }) => role === 'lead')
  const leadArt = lead ? castPortrait(lead.asset, 512) : null

  return (
    <MotionLink
      href={`/episodes/${stage.spec.id}`}
      initial="rest"
      animate="rest"
      whileHover="lift"
      whileFocus="lift"
      whileTap={{ scale: 0.97 }}
      variants={{ rest: { y: 0 }, lift: { y: -6 } }}
      transition={{ type: 'spring', stiffness: 380, damping: 22 }}
      className="group flex snap-start flex-col overflow-hidden rounded-card border-2 border-cream/15 bg-ink-soft transition-colors hover:border-marquee focus-visible:border-marquee focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-cream"
    >
      <div className="relative aspect-[4/3] overflow-hidden lg:aspect-square">
        {hasAsset(backdrop) && (
          <img
            src={assetUrl(backdrop, 768)}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-ink-soft via-transparent to-transparent" />
        {leadArt && (
          <motion.img
            src={leadArt}
            alt=""
            loading="lazy"
            variants={{ rest: { scale: 1 }, lift: { scale: 1.07 } }}
            className="absolute inset-x-0 bottom-0 mx-auto h-[90%] origin-bottom object-contain"
          />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4 max-sm:p-3">
        <div>
          <h3 className="font-display text-title font-bold text-balance text-cream max-sm:text-label">
            {stage.text.title}
          </h3>
          <p className="mt-1 text-body text-cream-dim max-sm:hidden">{stage.text.tagline}</p>
        </div>
        <div className="max-sm:hidden">
          <CastSummary stage={stage} />
        </div>
        <span className="mt-auto font-display text-label font-bold text-marquee">
          {t('pages.episodes.cardCta')}
        </span>
      </div>
    </MotionLink>
  )
}

function CastSummary({ stage }: { stage: StageView }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Pill className="pl-1">
        <span className="flex -space-x-2">
          {stage.spec.cast.map(({ id, asset }) => (
            <CastAvatar
              key={id}
              asset={asset}
              className="size-7 rounded-pill border-2 border-ink"
            />
          ))}
        </span>
        {t('pages.episodes.castCount', { count: stage.spec.cast.length })}
      </Pill>
      <Pill className="min-h-9">
        {t('episodes.situations', { ns: 'entry', count: stage.spec.situations.length })}
      </Pill>
    </div>
  )
}
