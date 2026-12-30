import { assetUrl, hasAsset } from '@ep/assets'
import type { PublicCatalogEpisode } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'wouter'
import { pickLocale } from '../components/StageLorePanels.tsx'
import { fetchCatalogEpisode } from '../features/catalog/catalogApi.ts'
import { useCatalog } from '../features/catalog/useCatalog.ts'
import { CatalogStandingBar } from '../features/creators/StandingBar.tsx'
import { genrePath } from '../features/explore/GenreRail.tsx'
import { Shelf } from '../features/explore/Shelf.tsx'
import { StoryCard } from '../features/explore/StoryCard.tsx'
import { PartList } from '../features/solo/PartList.tsx'
import { PlayerName } from '../features/solo/PlayerName.tsx'
import { SoloPlayLinks } from '../features/solo/SoloPlayLinks.tsx'
import { readSoloSave } from '../features/solo/soloSave.ts'
import { CastCard, StoryColumns, StoryCover } from '../features/story-page/StoryParts.tsx'
import { keepThaiWords } from '../lib/thaiWrap.ts'
import { ActorAvatar } from '../stage/renderers/ActorAvatar.tsx'
import { plateForStagePreset } from '../stage/renderers/stagePlates.ts'
import { HeroBones } from '../ui/Bones.tsx'
import { Button, buttonClass, Pill, StageFrame, Sticker } from '../ui/index.ts'

type StoryState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error' }
  | { status: 'ready'; episode: PublicCatalogEpisode }

function useStory(id: string | undefined): StoryState {
  const [state, setState] = useState<StoryState>({ status: 'loading' })
  useEffect(() => {
    if (!id) return
    let active = true
    setState({ status: 'loading' })
    fetchCatalogEpisode(id).then(
      (episode) =>
        active && setState(episode ? { status: 'ready', episode } : { status: 'missing' }),
      () => active && setState({ status: 'error' }),
    )
    return () => {
      active = false
    }
  }, [id])
  return state
}

export function StoryDetailPage() {
  const { t } = useTranslation()
  const { id } = useParams<{ id: string }>()
  const state = useStory(id)

  return (
    <StageFrame wide>
      <div className="flex flex-col gap-6 pt-2">
        <Link
          href="/episodes"
          className="inline-flex min-h-11 items-center text-label text-cream-dim underline"
        >
          {t('pages.catalog.back')}
        </Link>
        {state.status === 'loading' && <HeroBones label={t('pages.catalog.loading')} />}
        {state.status === 'missing' && (
          <p className="text-body text-cream-dim">{t('pages.catalog.notFound')}</p>
        )}
        {state.status === 'error' && (
          <p className="text-body text-onair" role="alert">
            {t('pages.catalog.error')}
          </p>
        )}
        {state.status === 'ready' && <StoryBody episode={state.episode} />}
      </div>
    </StageFrame>
  )
}

function StoryBody({ episode }: { episode: PublicCatalogEpisode }) {
  const { t, i18n } = useTranslation()
  const L = (th: string, en: string) => keepThaiWords(pickLocale(i18n.language, th, en))
  const [save] = useState(() => readSoloSave(episode.id))
  const situations = i18n.language.startsWith('th') ? episode.situationsTh : episode.situationsEn

  const plateId = plateForStagePreset(episode.stagePreset)
  const coverBackdrop =
    plateId ?? (hasAsset(episode.primaryBackdropId) ? episode.primaryBackdropId : undefined)
  const hasCustomCover = Boolean(episode.actorPreview && episode.actorPreview.kind !== 'portrait')
  const cover = hasCustomCover ? (
    <div className="relative isolate flex aspect-[3/4] items-end justify-center overflow-hidden rounded-card border-3 border-marquee bg-ink-soft shadow-offset-onair max-lg:aspect-[16/10] lg:sticky lg:top-24 lg:-rotate-1">
      {coverBackdrop && (
        <img
          src={assetUrl(coverBackdrop, 1024)}
          alt=""
          className="absolute inset-0 -z-10 size-full object-cover brightness-85"
        />
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 -z-5 h-1/2 bg-gradient-to-t from-ink/80 via-ink/25 to-transparent" />
      <ActorAvatar
        visual={episode.actorPreview}
        portrait={episode.cast[0]?.assetId}
        alt={L(episode.titleTh, episode.titleEn)}
        pose="neutral"
        className="h-[86%] w-[88%] object-contain object-bottom drop-shadow-lg"
      />
    </div>
  ) : (
    <StoryCover
      backdrop={episode.primaryBackdropId}
      portrait={episode.cast[0]?.assetId ?? 'cast.fantasy-throne.king.neutral'}
    />
  )

  return (
    <>
      <StoryColumns cover={cover}>
        <header className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            <Pill tone="marquee">
              {t('pages.catalog.episodeNumber', { count: episode.episodeNumber })}
            </Pill>
            <Pill>{t(`mood.${episode.mood}`)}</Pill>
            <Pill>{t('pages.catalog.difficulty', { count: episode.difficulty })}</Pill>
            <Pill>{t('pages.explore.minutes', { count: episode.minutes })}</Pill>
          </div>
          <h1 className="font-display text-display font-bold text-balance text-cream italic">
            {L(episode.titleTh, episode.titleEn)}
          </h1>
          <p className="text-lead text-cream">{L(episode.hookTh, episode.hookEn)}</p>
          <PartList storyId={episode.id} />
          <SoloEntry
            storyId={episode.id}
            after={
              episode.part && {
                id: episode.part.after,
                title: L(episode.part.titleTh, episode.part.titleEn),
              }
            }
          />
          <CatalogStandingBar story={episode.id} here={`/stories/${episode.id}`} />
        </header>
        <section aria-labelledby="story-cast" className="flex flex-col gap-4">
          <h2 id="story-cast" className="font-display text-heading font-bold text-cream">
            {t('pages.catalog.castHeading')}
          </h2>
          <ul className="grid gap-4 xl:grid-cols-2">
            {episode.cast.map((member) => (
              <CastCard
                key={member.id}
                portrait={member.assetId}
                visual={member.visual}
                name={L(member.nameTh, member.nameEn)}
                title={L(member.titleTh, member.titleEn)}
                about={L(member.personalityTh, member.personalityEn)}
                line={L(member.catchphraseTh, member.catchphraseEn)}
              />
            ))}
          </ul>
        </section>

        <section aria-labelledby="story-situations" className="flex flex-col gap-3">
          <h2 id="story-situations" className="font-display text-heading font-bold text-cream">
            {t('pages.catalog.situationsHeading')}
          </h2>
          <ol className="flex list-decimal flex-col gap-2 pl-6 text-body text-cream-dim">
            {situations.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        </section>

        <EndingList
          endings={episode.endings}
          found={save.endings.filter((id) => episode.endings.some((ending) => ending.id === id))}
        />
      </StoryColumns>
      <MoreLikeThis episode={episode} />
    </>
  )
}

const ALIKE = 12

function MoreLikeThis({ episode }: { episode: PublicCatalogEpisode }) {
  const { t } = useTranslation()
  const { catalog } = useCatalog()
  const alike = catalog?.items.filter(
    ({ id, seasonId }) => seasonId === episode.seasonId && id !== episode.id,
  )
  if (!alike?.length) return null
  return (
    <Shelf
      title={t('pages.explore.more')}
      all={{ href: genrePath(episode.seasonId), label: t('wall.all', { ns: 'create' }) }}
    >
      {alike.slice(0, ALIKE).map((item) => (
        <li key={item.id}>
          <StoryCard item={item} />
        </li>
      ))}
    </Shelf>
  )
}

function SoloEntry({ storyId, after }: Parameters<typeof SoloPlayLinks>[0]) {
  const { t } = useTranslation('solo')
  const [copied, setCopied] = useState(false)
  const copyShare = () => {
    const url = `${window.location.origin}/stories/${storyId}/play`
    navigator.clipboard
      .writeText(url)
      .then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2500)
      })
      .catch(() => undefined)
  }
  return (
    <>
      <ol className="flex flex-col gap-1 text-body text-cream-dim">
        {t('howTo', { returnObjects: true }).map((step, index) => (
          <li key={step} className="flex gap-2">
            <span className="font-display font-bold text-marquee">{index + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-3">
        <SoloPlayLinks storyId={storyId} after={after} />
        <Link href={`/room/new/setup?stage=${storyId}`} className={buttonClass('secondary', 'lg')}>
          {t('withFriends')}
        </Link>
        {!after && (
          <Button variant="secondary" size="lg" onClick={copyShare}>
            {t(copied ? 'preview.linkCopied' : 'preview.shareLink')}
          </Button>
        )}
        <Link href={`/create/new?from=${storyId}`} className={buttonClass('ghost', 'lg')}>
          {t('start.fromThis', { ns: 'studio' })}
        </Link>
      </div>
      <PlayerName />
    </>
  )
}

function EndingList({
  endings,
  found,
}: {
  endings: PublicCatalogEpisode['endings']
  found: readonly string[]
}) {
  const { t, i18n } = useTranslation()
  const L = (th: string, en: string) => keepThaiWords(pickLocale(i18n.language, th, en))
  return (
    <section aria-labelledby="story-endings" className="flex flex-col gap-3">
      <h2 id="story-endings" className="font-display text-heading font-bold text-cream">
        {t('found', { ns: 'solo', found: found.length, total: endings.length })}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {endings.map((ending) => {
          const seen = found.includes(ending.id)
          const mystery = ending.secret && !seen
          return (
            <li
              key={ending.id}
              className={`rounded-card border-2 bg-ink-soft p-4 ${seen ? 'border-marquee' : 'border-cream/15'}`}
            >
              <p className="flex items-center gap-2 font-display text-title font-bold text-cream">
                {seen && <Sticker id="sticker.star" alt={t('endingFound', { ns: 'solo' })} />}
                {mystery ? t('pages.catalog.secretEnding') : L(ending.titleTh, ending.titleEn)}
              </p>
              {/* The secret hint is a reward for reaching any other ending first. */}
              {(!mystery || found.length > 0) && (
                <p className="mt-1 text-small text-cream-dim">
                  {seen
                    ? L(ending.epilogueTh, ending.epilogueEn)
                    : L(ending.unlockHintTh, ending.unlockHintEn)}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
