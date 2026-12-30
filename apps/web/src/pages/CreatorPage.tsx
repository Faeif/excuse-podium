import { assetUrl, hasAsset } from '@ep/assets'
import type { CreatorPage as Creator, CreatorHomeLayout, CreatorPostItem } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'wouter'
import { MadeCard } from '../features/community/MadeCard.tsx'
import { RING } from '../features/creators/CreatorFace.tsx'
import { CreatorForm } from '../features/creators/CreatorForm.tsx'
import { fetchCreator, saveCreator } from '../features/creators/creatorsApi.ts'
import { GiftButton } from '../features/creators/GiftButton.tsx'
import { PenNameWorks } from '../features/creators/PenNameWorks.tsx'
import {
  ExternalLinkModal,
  LetterBoxSection,
  ManageHomeModal,
  PlaylistsTab,
} from '../features/creators/ProfileExtras.tsx'
import { penNameById } from '../features/creators/penNames.ts'
import { FollowButton } from '../features/creators/Toggles.tsx'
import { useLoaded } from '../features/creators/useLoaded.ts'
import { POSTER_GRID } from '../features/explore/StoryGrid.tsx'
import { PostCard, PostComposer } from '../features/social/PostFeedWidgets.tsx'
import { fetchCreatorByHandle, fetchPosts } from '../features/social/socialApi.ts'
import { keepThaiWords } from '../lib/thaiWrap.ts'
import { HeroBones } from '../ui/Bones.tsx'
import {
  IconCheck,
  IconChevron,
  IconCompass,
  IconFilm,
  IconFolder,
  IconHome,
  IconSpark,
  IconTrophy,
  IconX,
} from '../ui/ExploreIcons.tsx'
import { Button, buttonClass, Pill, StageFrame } from '../ui/index.ts'
import { NotFoundPage } from './NotFoundPage.tsx'

type ProfileTab = 'home' | 'stories' | 'playlists' | 'posts' | 'shorts'

const DEFAULT_LAYOUT: CreatorHomeLayout = {
  showLetters: true,
  showPosts: true,
  showPopular: true,
  showPinned: true,
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}m`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`
  return String(n)
}

/**
 * Khui AI-inspired Creator Profile (`/@:handle` canonical URL + `/c/:id` permalink).
 * Features: 160px full-bleed banner (hidden cleanly when empty), framed circular avatar,
 * 3 interactive stats + Plays/Hearts breakdown popover, Copy @handle, free auto-handle claim banner,
 * safe external link confirmation modal, 5-icon tab bar (Home, Stories, Playlists, Posts, Shorts).
 */
export function CreatorPage({ handleParam }: { handleParam?: string | undefined } = {}) {
  const { id } = useParams<{ id?: string }>()
  const [, navigate] = useLocation()
  const { t, i18n } = useTranslation('create')
  const { t: tc } = useTranslation()
  const locale = normalizeLocale(i18n.language)
  const loadKey = handleParam ? `h:${handleParam}:${locale}` : `id:${id ?? ''}:${locale}`

  const [creator, setCreator] = useLoaded<Creator>(
    () =>
      handleParam ? fetchCreatorByHandle(handleParam, locale) : fetchCreator(id ?? '', locale),
    loadKey,
  )
  const [tab, setTab] = useState<ProfileTab>('home')
  const [editOpen, setEditOpen] = useState(false)
  const [manageHomeOpen, setManageHomeOpen] = useState(false)
  const [externalUrl, setExternalUrl] = useState<string | null>(null)
  const [posts, setPosts] = useState<CreatorPostItem[]>([])
  const [postsLoading, setPostsLoading] = useState(false)

  const pen = !handleParam && id ? penNameById(id) : undefined

  // Keep canonical `/@handle` cleanly in the address bar (for `/c/:id` or old-handle 30-day redirects).
  useEffect(() => {
    if (!creator || creator === 'failed' || pen) return
    if (creator.handle) {
      const canonical = `/@${creator.handle}`
      if (!handleParam || handleParam.toLowerCase() !== creator.handle.toLowerCase()) {
        navigate(canonical, { replace: true })
      }
    }
  }, [creator, handleParam, pen, navigate])

  useEffect(() => {
    if (!creator || creator === 'failed' || pen) return
    let active = true
    setPostsLoading(true)
    fetchPosts({ scope: 'creator', creatorId: creator.id })
      .then((res) => active && setPosts(res.posts))
      .catch(() => {})
      .finally(() => active && setPostsLoading(false))
    return () => {
      active = false
    }
  }, [creator, pen])

  if (creator === 'failed') return <NotFoundPage />
  if (!creator) {
    return (
      <StageFrame wide>
        <HeroBones label={t('creator.loading')} />
      </StageFrame>
    )
  }

  const layout: CreatorHomeLayout = { ...DEFAULT_LAYOUT, ...(creator.homeLayout ?? {}) }

  async function saveHomeLayout(nextLayout: CreatorHomeLayout) {
    if (!creator || creator === 'failed') return
    const saved = await saveCreator({
      name: creator.name,
      handle: creator.handle ?? null,
      face: creator.face,
      avatarAssetId: creator.avatarAssetId ?? null,
      bannerAssetId: creator.bannerAssetId ?? null,
      greeting: creator.greeting,
      about: creator.about,
      home: creator.home,
      frame: creator.frame,
      pinned: creator.pinned,
      links: creator.links,
      showLikes: creator.showLikes,
      homeLayout: nextLayout,
    }).catch(() => null)
    if (saved) setCreator({ ...creator, ...saved })
    setManageHomeOpen(false)
  }

  const TABS: Array<{ id: ProfileTab; label: string; icon: typeof IconHome }> = [
    { id: 'home', label: tc('social.profile.tabs.home'), icon: IconHome },
    { id: 'stories', label: tc('social.profile.tabs.stories'), icon: IconCompass },
    { id: 'playlists', label: tc('social.profile.tabs.playlists'), icon: IconFolder },
    { id: 'posts', label: tc('social.profile.tabs.posts'), icon: IconSpark },
    { id: 'shorts', label: tc('social.profile.tabs.shorts'), icon: IconFilm },
  ]

  return (
    <StageFrame wide>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 pb-10">
        {creator.isMine && creator.handleIsAuto && creator.handle && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border-2 border-marquee/50 bg-marquee/10 px-4 py-3">
            <p className="text-small font-bold text-cream">
              {tc('social.profile.autoHandleBanner', { handle: creator.handle })}
            </p>
            <Button size="sm" onClick={() => setEditOpen(true)}>
              {tc('social.profile.claimHandleCta')}
            </Button>
          </div>
        )}

        <ProfileHeader
          creator={creator}
          pen={Boolean(pen)}
          onChange={setCreator}
          onOpenEdit={() => setEditOpen(true)}
          onOpenLink={setExternalUrl}
        />

        {pen ? (
          <PenNameWorks pen={pen} />
        ) : (
          <>
            <nav
              aria-label={tc('social.profile.tabs.stories')}
              className="grid grid-cols-5 border-b border-cream/15"
            >
              {TABS.map(({ id: tabId, label, icon: Icon }) => {
                const active = tab === tabId
                return (
                  <button
                    key={tabId}
                    type="button"
                    aria-label={label}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setTab(tabId)}
                    className={`relative flex min-h-13 cursor-pointer flex-col items-center justify-center gap-0.5 transition-colors ${
                      active ? 'text-marquee' : 'text-cream-dim hover:text-cream'
                    }`}
                  >
                    <Icon size={20} />
                    <span className="text-micro font-bold max-sm:hidden">{label}</span>
                    {active && (
                      <span className="absolute inset-x-4 bottom-0 h-0.5 rounded-pill bg-marquee" />
                    )}
                  </button>
                )
              })}
            </nav>

            {tab === 'home' && (
              <HomeTab
                creator={creator}
                layout={layout}
                posts={posts}
                onOpenManageHome={() => setManageHomeOpen(true)}
                onOpenAllPosts={() => setTab('posts')}
              />
            )}
            {tab === 'stories' && <WorksTab creator={creator} onChange={setCreator} />}
            {tab === 'playlists' && <PlaylistsTab creator={creator} />}
            {tab === 'posts' && (
              <section className="mx-auto flex w-full max-w-2xl flex-col gap-4">
                {creator.isMine ? (
                  <PostComposer
                    ownStories={creator.stories}
                    onCreated={(post) => setPosts((prev) => [post, ...prev])}
                  />
                ) : (
                  <LetterBoxSection creator={creator} compact />
                )}
                {postsLoading ? (
                  <p className="py-8 text-center text-caption text-cream-dim">
                    {tc('pages.catalog.loading')}
                  </p>
                ) : posts.length === 0 ? (
                  <p className="py-10 text-center text-lead text-cream-dim">
                    {tc('social.feed.empty')}
                  </p>
                ) : (
                  posts.map((post) => (
                    <PostCard
                      key={post.id}
                      post={post}
                      onDeleted={(pid) => setPosts((prev) => prev.filter((p) => p.id !== pid))}
                      onUpdated={(next) =>
                        setPosts((prev) => prev.map((p) => (p.id === next.id ? next : p)))
                      }
                    />
                  ))
                )}
              </section>
            )}
            {tab === 'shorts' && <ShortsTab creator={creator} />}
          </>
        )}
      </div>

      {editOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            aria-label={tc('common.close')}
            onClick={() => setEditOpen(false)}
            className="absolute inset-0 cursor-default"
          />
          <div className="relative z-10 flex max-h-[88vh] w-full max-w-xl flex-col gap-3 overflow-y-auto rounded-card border-2 border-cream/20 bg-ink-soft p-5 shadow-offset-onair">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lead font-black text-cream">{t('creator.edit')}</h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                aria-label={tc('common.close')}
                className="cursor-pointer rounded-pill p-1 text-cream-dim hover:text-cream"
              >
                <IconX size={16} />
              </button>
            </div>
            <CreatorForm
              creator={creator}
              onSaved={(saved) => {
                setCreator({ ...creator, ...saved })
                setEditOpen(false)
                if (saved.handle) navigate(`/@${saved.handle}`, { replace: true })
              }}
            />
          </div>
        </div>
      )}

      {manageHomeOpen && (
        <ManageHomeModal
          layout={layout}
          onSave={(next) => void saveHomeLayout(next)}
          onClose={() => setManageHomeOpen(false)}
        />
      )}

      {externalUrl && <ExternalLinkModal url={externalUrl} onClose={() => setExternalUrl(null)} />}
    </StageFrame>
  )
}

function ProfileHeader({
  creator,
  pen,
  onChange,
  onOpenEdit,
  onOpenLink,
}: {
  creator: Creator
  pen: boolean
  onChange: (next: Creator) => void
  onOpenEdit: () => void
  onOpenLink: (url: string) => void
}) {
  const { t } = useTranslation('create')
  const { t: tc } = useTranslation()
  const [exactFollowers, setExactFollowers] = useState(false)
  const [breakdownOpen, setBreakdownOpen] = useState(false)
  const [bioExpanded, setBioExpanded] = useState(false)
  const [copied, setCopied] = useState(false)

  const bannerUrl = creator.bannerAssetId
    ? `/api/assets/${creator.bannerAssetId}`
    : creator.home && hasAsset(creator.home)
      ? assetUrl(creator.home, 1536)
      : null

  const avatarSrc = creator.avatarAssetId
    ? `/api/assets/${creator.avatarAssetId}`
    : hasAsset(creator.face)
      ? assetUrl(creator.face, 512)
      : assetUrl('avatar.f1-creator', 256)

  const here = creator.handle ? `/@${creator.handle}` : `/c/${creator.id}`
  const totalEngagement = creator.plays + creator.hearts
  const linkOrder = ['x', 'youtube', 'tiktok', 'discord', 'website', 'donate'] as const
  const linkEntries = linkOrder
    .map((key) => [key, creator.links?.[key]] as const)
    .filter((pair): pair is readonly [(typeof linkOrder)[number], string] => Boolean(pair[1]))

  function copyProfileUrl() {
    const full = `${window.location.origin}${here}`
    void navigator.clipboard?.writeText(full).catch(() => {})
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  return (
    <section className="flex flex-col gap-4 overflow-hidden rounded-card border-2 border-cream/15 bg-ink-soft/70">
      {bannerUrl && (
        <div className="relative h-40 w-full overflow-hidden bg-ink">
          <img src={bannerUrl} alt="" className="size-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink-soft/80 via-transparent to-transparent" />
        </div>
      )}

      <div className={`flex flex-col gap-4 px-5 pb-5 ${bannerUrl ? '-mt-10' : 'pt-5'}`}>
        {/* Instagram / Khui-style top identity row: Framed Avatar + 3 interactive stats */}
        <div className="flex items-end justify-between gap-4 sm:items-center sm:gap-6">
          <div
            className={`relative size-20 shrink-0 overflow-hidden rounded-pill border-4 ${RING[creator.frame]} bg-ink shadow-offset-onair sm:size-24`}
          >
            <img src={avatarSrc} alt={creator.name} className="size-full object-cover object-top" />
          </div>

          <div className="grid flex-1 grid-cols-3 gap-2 text-center">
            <div className="flex flex-col">
              <strong className="font-display text-title font-black text-cream tabular-nums">
                {creator.isMine && creator.stories.length === 0
                  ? (creator.following ?? 0)
                  : creator.stories.length}
              </strong>
              <span className="text-micro text-cream-dim">
                {creator.isMine && creator.stories.length === 0
                  ? tc('social.profile.stats.following')
                  : tc('social.profile.stats.stories')}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setExactFollowers((v) => !v)}
              className="flex cursor-pointer flex-col items-center rounded-lg py-0.5 hover:bg-ink/60"
            >
              <strong className="font-display text-title font-black text-cream tabular-nums">
                {exactFollowers
                  ? creator.followers.toLocaleString()
                  : formatCompact(creator.followers)}
              </strong>
              <span className="text-micro text-cream-dim">
                {tc('social.profile.stats.followers')}
              </span>
            </button>

            <div className="relative flex flex-col items-center">
              <button
                type="button"
                onClick={() => setBreakdownOpen((v) => !v)}
                className="flex cursor-pointer flex-col items-center rounded-lg px-2 py-0.5 hover:bg-ink/60"
              >
                <strong className="inline-flex items-center gap-0.5 font-display text-title font-black text-cream tabular-nums">
                  {formatCompact(totalEngagement)}
                  <IconChevron size={13} direction="down" />
                </strong>
                <span className="text-micro text-cream-dim">
                  {tc('social.profile.stats.engagement')}
                </span>
              </button>
              {breakdownOpen && (
                <div className="absolute top-full right-0 z-30 mt-2 w-52 rounded-xl border border-cream/20 bg-ink p-3 text-left shadow-offset-onair">
                  <div className="flex justify-between text-caption text-cream-dim">
                    <span>{tc('social.profile.stats.plays')}</span>
                    <strong className="font-mono text-cream">
                      {creator.plays.toLocaleString()}
                    </strong>
                  </div>
                  <div className="mt-1.5 flex justify-between text-caption text-cream-dim">
                    <span>{tc('social.profile.stats.hearts')}</span>
                    <strong className="font-mono text-cream">
                      {creator.hearts.toLocaleString()}
                    </strong>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Name, @handle + Copy link, Badges */}
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-heading font-black text-cream sm:text-display">
              {creator.name}
            </h1>
            {pen && <Pill tone="marquee">{t('creator.team')}</Pill>}
          </div>

          {creator.handle && (
            <button
              type="button"
              onClick={copyProfileUrl}
              title={tc('social.profile.copyLink')}
              className="inline-flex w-fit cursor-pointer items-center gap-1.5 font-mono text-caption text-cream-dim hover:text-marquee"
            >
              <span>@{creator.handle}</span>
              {copied ? (
                <span className="inline-flex items-center gap-1 text-micro font-bold text-saved">
                  <IconCheck size={12} /> {tc('social.profile.copiedLink')}
                </span>
              ) : (
                <span className="text-micro underline">{tc('social.profile.copyLink')}</span>
              )}
            </button>
          )}

          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-pill border border-marquee/40 bg-marquee/15 px-2.5 py-0.5 font-display text-micro font-bold text-marquee">
              <IconTrophy size={12} />
              {creator.plays >= 100
                ? tc('social.profile.badgePopular')
                : creator.stories.length > 0
                  ? tc('social.profile.badgeTrailblazer')
                  : tc('social.profile.badgeCreator')}
            </span>
            {creator.greeting && (
              <span className="rounded-pill bg-ink px-2.5 py-0.5 text-micro text-cream-dim">
                “{keepThaiWords(creator.greeting)}”
              </span>
            )}
          </div>
        </div>

        {/* External & Support Links (with safe Leaving modal) */}
        {linkEntries.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {linkEntries.map(([key, url]) => (
              <button
                key={key}
                type="button"
                onClick={() => url && onOpenLink(url)}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-pill border px-3 py-1 text-caption font-bold transition-colors ${
                  key === 'donate'
                    ? 'border-marquee/50 bg-marquee/15 text-marquee hover:bg-marquee hover:text-ink'
                    : 'border-cream/20 bg-ink text-cream-dim hover:border-marquee hover:text-cream'
                }`}
              >
                <span>{tc(`social.profile.links.${key}`)}</span>
              </button>
            ))}
          </div>
        )}

        {/* Expandable Bio */}
        {creator.about && (
          <div className="max-w-xl border-l-2 border-cream/30 pl-3">
            <p
              className={`text-small leading-relaxed whitespace-pre-wrap text-cream ${
                bioExpanded ? '' : 'line-clamp-3'
              }`}
            >
              {keepThaiWords(creator.about)}
            </p>
            {creator.about.length > 100 && (
              <button
                type="button"
                onClick={() => setBioExpanded((v) => !v)}
                className="mt-1 cursor-pointer text-caption font-bold text-cream-dim hover:text-marquee"
              >
                {tc(bioExpanded ? 'social.profile.showLess' : 'social.profile.readMore')}
              </button>
            )}
          </div>
        )}

        {/* Primary Full-Width CTA row (Khui AI style) */}
        {creator.isMine ? (
          <Button variant="secondary" onClick={onOpenEdit} className="w-full">
            {t('creator.edit')}
          </Button>
        ) : (
          <div className="flex items-center gap-2">
            <div className="flex-1 [&>button]:w-full">
              <FollowButton
                creator={creator.id}
                isFollowing={creator.isFollowing}
                here={here}
                onChange={(isOn) =>
                  onChange({ ...creator, followers: creator.followers + (isOn ? 1 : -1) })
                }
              />
            </div>
            {creator.gift && (
              <GiftButton
                creator={creator.id}
                name={creator.name}
                price={creator.gift}
                here={here}
              />
            )}
          </div>
        )}
      </div>
    </section>
  )
}

function HomeTab({
  creator,
  layout,
  posts,
  onOpenManageHome,
  onOpenAllPosts,
}: {
  creator: Creator
  layout: CreatorHomeLayout
  posts: readonly CreatorPostItem[]
  onOpenManageHome: () => void
  onOpenAllPosts: () => void
}) {
  const { t } = useTranslation('create')
  const { t: tc } = useTranslation()
  const pinnedStory = creator.stories.find((s) => s.slug === creator.pinned)
  const popularStories = useMemo(
    () => creator.stories.toSorted((a, b) => (b.hearts ?? 0) - (a.hearts ?? 0)).slice(0, 6),
    [creator.stories],
  )

  return (
    <div className="flex flex-col gap-6">
      {creator.isMine && (
        <Button variant="secondary" onClick={onOpenManageHome} className="w-full">
          {tc('social.profile.manageHome')}
        </Button>
      )}

      {layout.showLetters && <LetterBoxSection creator={creator} />}

      {layout.showPosts && posts.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lead font-black text-cream">
              {tc('social.profile.manageHomeSections.showPosts')}
            </h2>
            <button
              type="button"
              onClick={onOpenAllPosts}
              className="cursor-pointer text-caption font-bold text-marquee hover:underline"
            >
              {tc('social.profile.tabs.posts')} →
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {posts.slice(0, 2).map((post) => (
              <div
                key={post.id}
                className="flex flex-col gap-2 rounded-card border border-cream/15 bg-ink-soft p-3.5"
              >
                <p className="line-clamp-3 text-small text-cream">{post.body}</p>
                <span className="text-micro text-cream-dim">
                  {new Date(post.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {layout.showPinned && pinnedStory && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-lead font-black text-cream">
            {tc('social.profile.manageHomeSections.showPinned')}
          </h2>
          <div className="max-w-xs">
            <MadeCard story={pinnedStory} isPinned />
          </div>
        </section>
      )}

      {layout.showPopular && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-lead font-black text-cream">
            {tc('social.profile.manageHomeSections.showPopular')}
          </h2>
          {popularStories.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-card border border-cream/10 bg-ink-soft/60 py-10 text-center">
              <p className="text-lead text-cream-dim">
                {t(creator.isMine ? 'creator.noneMine' : 'creator.none')}
              </p>
              {creator.isMine && (
                <Link href="/create" className={buttonClass('primary', 'sm')}>
                  {t('mine.heading')}
                </Link>
              )}
            </div>
          ) : (
            <ul className={POSTER_GRID}>
              {popularStories.map((story) => (
                <li key={story.slug}>
                  <MadeCard story={story} isPinned={story.slug === creator.pinned} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}

function WorksTab({ creator, onChange }: { creator: Creator; onChange: (next: Creator) => void }) {
  const { t } = useTranslation('create')
  const { stories, pinned, isMine, name, face, greeting, about, home, frame } = creator
  const sorted = stories.toSorted((a, b) => Number(b.slug === pinned) - Number(a.slug === pinned))
  const pin = async (slug: string | null) => {
    const saved = await saveCreator({
      name,
      handle: creator.handle ?? null,
      face,
      avatarAssetId: creator.avatarAssetId ?? null,
      bannerAssetId: creator.bannerAssetId ?? null,
      greeting,
      about,
      home,
      frame,
      pinned: slug,
      links: creator.links,
    }).catch(() => null)
    if (saved) onChange({ ...creator, pinned: saved.pinned })
  }
  return (
    <section aria-labelledby="works" className="flex flex-col gap-4">
      <h2 id="works" className="font-display text-heading font-black text-cream italic">
        {t('creator.works', { count: stories.length })}
      </h2>
      {stories.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-lead text-cream-dim">
            {t(isMine ? 'creator.noneMine' : 'creator.none')}
          </p>
          {isMine && (
            <Link href="/episodes/mine" className={buttonClass()}>
              {t('mine.heading')}
            </Link>
          )}
        </div>
      ) : (
        <ul className={POSTER_GRID}>
          {sorted.map((story) => (
            <li key={story.slug} className="flex flex-col gap-1">
              <MadeCard story={story} isPinned={story.slug === pinned} />
              {isMine && (
                <button
                  type="button"
                  onClick={() => void pin(story.slug === pinned ? null : story.slug)}
                  className="min-h-11 cursor-pointer self-start text-caption font-bold text-cream-dim underline hover:text-cream"
                >
                  {t(story.slug === pinned ? 'creator.unpin' : 'creator.pin')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ShortsTab({ creator }: { creator: Creator }) {
  const { t } = useTranslation()
  const shorts = creator.stories.filter((s) => (s.minutes ?? 6) <= 4)
  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-display text-heading font-black text-cream">
        {t('social.profile.shorts.heading')}
      </h2>
      {shorts.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-card border border-cream/10 bg-ink-soft/60 py-12 text-center">
          <p className="text-lead text-cream-dim">{t('social.profile.shorts.empty')}</p>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {shorts.map((story) => (
            <li key={story.slug}>
              <MadeCard story={story} isPinned={story.slug === creator.pinned} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
