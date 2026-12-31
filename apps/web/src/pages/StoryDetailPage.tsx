import { assetUrl, hasAsset } from '@ep/assets'
import type { PublicCatalogEpisode } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'wouter'
import { pickLocale } from '../components/StageLorePanels.tsx'
import { fetchCatalogEpisode } from '../features/catalog/catalogApi.ts'
import { useCatalog } from '../features/catalog/useCatalog.ts'
import { CatalogStandingBar } from '../features/creators/StandingBar.tsx'
import { loginPath } from '../features/entry/returnPath.ts'
import { genrePath } from '../features/explore/GenreRail.tsx'
import { Shelf } from '../features/explore/Shelf.tsx'
import { StoryCard } from '../features/explore/StoryCard.tsx'
import { CommunityPledgeModal } from '../features/onboarding/CommunityPledgeModal.tsx'
import { CommentSection } from '../features/social/CommentSection.tsx'
import { startInboxThread } from '../features/solo/extrasApi.ts'
import { PartList } from '../features/solo/PartList.tsx'
import { PlayerName } from '../features/solo/PlayerName.tsx'
import { SoloPlayLinks } from '../features/solo/SoloPlayLinks.tsx'
import { readSoloSave } from '../features/solo/soloSave.ts'
import { CastCard, StoryColumns, StoryCover } from '../features/story-page/StoryParts.tsx'
import { keepThaiWords } from '../lib/thaiWrap.ts'
import { ActorAvatar } from '../stage/renderers/ActorAvatar.tsx'
import { plateForStagePreset } from '../stage/renderers/stagePlates.ts'
import { HeroBones } from '../ui/Bones.tsx'
import { IconChat } from '../ui/ExploreIcons.tsx'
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
      <CommunityPledgeModal />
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
  const isTh = i18n.language.startsWith('th')
  const L = (th: string, en: string) => keepThaiWords(pickLocale(i18n.language, th, en))
  const locEntry = episode.localized?.[i18n.language]
  const displayTitle = locEntry?.title ?? L(episode.titleTh, episode.titleEn)
  const displayHook = locEntry?.hook ?? L(episode.hookTh, episode.hookEn)
  const displayTrope = locEntry?.trope ?? L(episode.tropeInspirationTh, episode.tropeInspirationEn)
  const isFlagshipSaga = episode.id.startsWith('saga-')
  const [save] = useState(() => readSoloSave(episode.id))
  const situations = isTh ? episode.situationsTh : episode.situationsEn
  const openingChapter = episode.chapters[0]
  const leadMember = episode.cast[0]

  const plateId = plateForStagePreset(episode.stagePreset)
  const coverBackdrop =
    plateId ?? (hasAsset(episode.primaryBackdropId) ? episode.primaryBackdropId : undefined)
  const hasCustomCover = Boolean(episode.actorPreview && episode.actorPreview.kind !== 'portrait')
  const isFullPoster = episode.primaryBackdropId.startsWith('poster.')
  const cover = isFullPoster ? (
    <StoryCover backdrop={episode.primaryBackdropId} />
  ) : hasCustomCover ? (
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
        alt={displayTitle}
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
            {episode.visualStyle && episode.visualStyle !== 'portrait' && (
              <Pill>{episode.visualStyle.toUpperCase()}</Pill>
            )}
            {episode.format && <Pill>{episode.format}</Pill>}
            {(episode.tags ?? []).map((tag) => (
              <Pill key={tag}>#{tag}</Pill>
            ))}
          </div>
          <h1 className="font-display text-display font-bold text-balance text-cream italic">
            {displayTitle}
          </h1>
          <p className="text-lead text-cream">{displayHook}</p>
          {/* Role & Opening Scene Preview (minimine-inspired clarity) */}
          <div className="flex flex-col gap-3 rounded-card border-2 border-cream/15 bg-ink-soft/80 p-4">
            <div className="flex flex-col gap-1 border-l-3 border-marquee pl-3">
              <span className="font-display text-caption font-bold text-marquee">
                {t('pages.explore.yourRole')}
              </span>
              <p className="text-small text-cream">
                {(() => {
                  const status =
                    locEntry?.initialStatus ??
                    L(episode.relationship.initialStatusTh, episode.relationship.initialStatusEn)
                  const trope = displayTrope
                  const prefix = status.slice(0, 18)
                  if (!trope || trope.startsWith(prefix) || status.startsWith(trope.slice(0, 18))) {
                    return trope.length >= status.length ? trope : status
                  }
                  return `${status} — ${trope}`
                })()}
              </p>
            </div>
            {openingChapter && (
              <div className="flex flex-col gap-1.5 rounded-lg border border-cream/10 bg-ink/70 p-3">
                <span className="font-mono text-caption text-cream-dim">
                  {locEntry?.act1Header ??
                    L(openingChapter.locationHeaderTh, openingChapter.locationHeaderEn)}
                </span>
                <p className="text-small text-cream-dim italic">
                  {locEntry?.act1Desc ?? L(openingChapter.narrationTh, openingChapter.narrationEn)}
                </p>
                <p className="border-l-2 border-marquee pl-2.5 font-display text-body font-bold text-cream">
                  {leadMember ? `${L(leadMember.nameTh, leadMember.nameEn)}: ` : ''}“
                  {(
                    locEntry?.act1LeadLine ??
                    L(openingChapter.leadLineTh, openingChapter.leadLineEn)
                  ).replace(/^[“"]|[”"]$/g, '')}
                  ”
                </p>
              </div>
            )}
          </div>
          <PartList storyId={episode.id} />
          <SoloEntry
            storyId={episode.id}
            leadCharacterId={leadMember?.id}
            hasSaga={isFlagshipSaga}
            eventNodeCount={episode.eventNodeCount}
            supportsMultiplayer={episode.playModes.some((m) => m === 'party' || m === 'online')}
            allowRemix={episode.allowRemix !== false}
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

        <CommentSection targetKind="catalog" targetId={episode.id} />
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

function SoloEntry({
  storyId,
  leadCharacterId,
  hasSaga = false,
  eventNodeCount,
  supportsMultiplayer = true,
  allowRemix = true,
  after,
}: Parameters<typeof SoloPlayLinks>[0] & {
  leadCharacterId?: string | undefined
  hasSaga?: boolean
  eventNodeCount?: number | undefined
  supportsMultiplayer?: boolean
  allowRemix?: boolean
}) {
  const { t, i18n } = useTranslation('solo')
  const { t: tc } = useTranslation()
  const locale = normalizeLocale(i18n.language)
  const [, navigate] = useLocation()
  const [copied, setCopied] = useState(false)
  const [startingChat, setStartingChat] = useState(false)
  const [chatError, setChatError] = useState(false)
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
  const openDirectChat = async () => {
    if (startingChat) return
    setStartingChat(true)
    setChatError(false)
    try {
      const res = await startInboxThread(storyId, {
        locale,
        ...(leadCharacterId ? { characterId: leadCharacterId } : {}),
      })
      if (res === 'signedOut') {
        navigate(loginPath(`/stories/${storyId}`))
        return
      }
      if (!res) {
        setChatError(true)
        return
      }
      navigate(`/inbox?story=${encodeURIComponent(storyId)}`)
    } catch {
      setChatError(true)
    } finally {
      setStartingChat(false)
    }
  }
  const guideSteps = (
    hasSaga
      ? t('saga.howToSaga', { returnObjects: true, count: eventNodeCount ?? 0 })
      : t('howTo', { returnObjects: true })
  ) as string[]

  return (
    <>
      <ol className="flex flex-col gap-1 text-body text-cream-dim">
        {guideSteps.map((step, index) => (
          <li key={step} className="flex gap-2">
            <span className="font-display font-bold text-marquee">{index + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-3">
        <SoloPlayLinks storyId={storyId} after={after} />
        <Button
          variant="secondary"
          size="lg"
          disabled={startingChat}
          onClick={() => void openDirectChat()}
        >
          <IconChat size={17} />
          {tc(startingChat ? 'pages.explore.openingChat' : 'pages.explore.chatNow')}
        </Button>
        {supportsMultiplayer && (
          <Link
            href={`/room/new/setup?stage=${storyId}`}
            className={buttonClass('secondary', 'lg')}
          >
            {t('withFriends')}
          </Link>
        )}
        {!after && (
          <Button variant="secondary" size="lg" onClick={copyShare}>
            {t(copied ? 'preview.linkCopied' : 'preview.shareLink')}
          </Button>
        )}
        {allowRemix && (
          <Link href={`/create/new?from=${storyId}`} className={buttonClass('ghost', 'lg')}>
            {t('start.fromThis', { ns: 'studio' })}
          </Link>
        )}
      </div>
      {chatError && (
        <p role="alert" className="text-caption font-bold text-onair">
          {t('saga.chatStartError')}
        </p>
      )}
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
