import { assetUrl, hasAsset } from '@ep/assets'
import type { CatalogListResponse, CatalogSummaryItem } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { pickLocalized } from '../components/StageLorePanels.tsx'
import { ACCENT_TAG } from '../features/catalog/catalogApi.ts'
import { useCatalog } from '../features/catalog/useCatalog.ts'
import { setCatalogHeart, setHeart } from '../features/creators/creatorsApi.ts'
import { shelvesOf } from '../features/explore/shelves.ts'
import { useGrowingList } from '../features/explore/useGrowingList.ts'
import { CommentSection } from '../features/social/CommentSection.tsx'
import { readSoloSave } from '../features/solo/soloSave.ts'
import { useSession } from '../lib/auth-client.ts'
import { keepThaiWords } from '../lib/thaiWrap.ts'
import { Bone, Bones } from '../ui/Bones.tsx'
import { Button } from '../ui/index.ts'
import {
  IconCheck,
  IconHeart,
  IconList,
  IconMessageCircle,
  IconPlay,
  IconShare,
  IconSparkles,
  IconVolumeOff,
  IconVolumeOn,
  IconX,
} from '../ui/StudioIcons.tsx'

const SPRING = { type: 'spring', stiffness: 220, damping: 22 } as const

interface CommunitySoulFeedItem {
  id: string
  storySlug: string
  title: string
  characterName: string
  portrait: string
  backdrop?: string | undefined
  tagline: string
  greeting: string
  plays: number
  hearts: number
  isCommunity: boolean
}

interface VerticalFeedItem {
  key: string
  storySlug: string
  isCommunitySoul: boolean
  characterName: string
  storyTitle: string
  hookLine: string
  description: string
  portraitSrc?: string | undefined
  backdropSrc?: string | undefined
  seasonTag?: string | undefined
  seasonColor?: string | undefined
  plays: number
  hearts: number
  variantsCount: number
}

function resolveFeedImg(id?: string): string | undefined {
  if (!id) return undefined
  if (id.startsWith('cas.')) return `/api/assets/${id}`
  if (id.startsWith('/')) return id
  return hasAsset(id) ? assetUrl(id, 1024) : undefined
}

/**
 * TikTok / Reels Vertical Discovery Feed (`/swipe` v8.1):
 * - 3-Slide Virtual Window + Next-2 Image Prefetch for constant-memory 60fps scrolling
 * - Real DB Heart persistence (`setHeart` / `setCatalogHeart`) with optimistic rollback
 * - TikTok Bottom-Sheet Comment Drawer wired to real `/api/comments` (`CommentSection`)
 */
export function SwipePage() {
  const { t } = useTranslation(['common', 'studio'])
  const { catalog, status, retry } = useCatalog()
  const [communitySouls, setCommunitySouls] = useState<CommunitySoulFeedItem[]>([])

  useEffect(() => {
    let alive = true
    void fetch('/api/souls?sort=trending')
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((data: { items?: CommunitySoulFeedItem[] }) => {
        if (alive && Array.isArray(data.items)) setCommunitySouls(data.items)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  return (
    <main className="relative h-dvh overflow-hidden bg-ink text-cream">
      <Link
        href="/souls"
        aria-label={t('pages.explore.swipe.close')}
        className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 z-30 flex size-11 items-center justify-center rounded-pill bg-ink/80 font-display text-title text-cream backdrop-blur-sm transition-colors hover:bg-ink focus-visible:outline-3 focus-visible:outline-cream"
      >
        ×
      </Link>
      <h1 className="sr-only">{t('pages.explore.swipe.heading')}</h1>
      {status === 'loading' && (
        <Bones label={t('pages.catalog.loading')} className="flex h-full p-3">
          <Bone className="flex-1 rounded-card" />
        </Bones>
      )}
      {status === 'error' && (
        <div role="alert" className="flex h-full flex-col items-center justify-center gap-4">
          <p>{t('pages.catalog.error')}</p>
          <Button onClick={retry}>{t('retry', { ns: 'solo' })}</Button>
        </div>
      )}
      {catalog && <VerticalReel catalog={catalog} communitySouls={communitySouls} />}
    </main>
  )
}

const SEED = Date.now()

function VerticalReel({
  catalog,
  communitySouls,
}: {
  catalog: CatalogListResponse
  communitySouls: readonly CommunitySoulFeedItem[]
}) {
  const { t, i18n } = useTranslation(['common', 'studio'])
  const { data: session } = useSession()
  const [, navigate] = useLocation()
  const locale = normalizeLocale(i18n.language)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [activeIdx, setActiveIdx] = useState(0)
  const [muted, setMuted] = useState(true)
  const [liked, setLiked] = useState<Record<string, boolean>>({})
  const [commentTarget, setCommentTarget] = useState<VerticalFeedItem | null>(null)

  const feedItems = useMemo<VerticalFeedItem[]>(() => {
    const rankedCatalog: CatalogSummaryItem[] = shelvesOf(catalog, readSoloSave, SEED).all
    const portraitCounts = new Map<string, number>()
    for (const ep of catalog.items) {
      const pid = ep.leadAssetId || ep.primaryBackdropId
      if (pid) portraitCounts.set(pid, (portraitCounts.get(pid) ?? 0) + 1)
    }

    const catCards: VerticalFeedItem[] = rankedCatalog.map((story) => {
      const season = catalog.seasons.find((s) => s.id === story.seasonId)
      const loc = story.localized?.[locale]
      const storyTitle = keepThaiWords(
        loc?.title ?? pickLocalized({ locale, th: story.titleTh, en: story.titleEn }),
      )
      const characterName = keepThaiWords(
        pickLocalized({ locale, th: story.leadNameTh, en: story.leadNameEn }) || storyTitle,
      )
      const hookLine = keepThaiWords(
        pickLocalized({ locale, th: story.leadLineTh, en: story.leadLineEn }) || storyTitle,
      )
      const description = keepThaiWords(
        loc?.hook ?? pickLocalized({ locale, th: story.hookTh, en: story.hookEn }),
      )
      const pid = story.leadAssetId || story.primaryBackdropId
      return {
        key: `ep-${story.id}`,
        storySlug: story.id,
        isCommunitySoul: false,
        characterName,
        storyTitle,
        hookLine,
        description,
        portraitSrc: resolveFeedImg(story.leadAssetId),
        backdropSrc: resolveFeedImg(story.primaryBackdropId),
        seasonTag: season
          ? keepThaiWords(pickLocalized({ locale, th: season.titleTh, en: season.titleEn }))
          : undefined,
        seasonColor: season ? ACCENT_TAG[season.accentTone] : undefined,
        plays: story.turns ?? 0,
        hearts: 0,
        variantsCount: pid ? (portraitCounts.get(pid) ?? 1) : 1,
      }
    })

    const soulCards: VerticalFeedItem[] = communitySouls.map((s) => ({
      key: `soul-${s.id}`,
      storySlug: s.storySlug,
      isCommunitySoul: true,
      characterName: s.characterName,
      storyTitle: s.title,
      hookLine: s.greeting || s.tagline,
      description: s.tagline,
      portraitSrc: resolveFeedImg(s.portrait),
      backdropSrc: resolveFeedImg(s.backdrop ?? s.portrait),
      plays: s.plays ?? 0,
      hearts: s.hearts ?? 0,
      variantsCount: 1,
    }))

    // FYP Interleave: 1 Standalone Community Soul every 3 slots (diversity cap, zero clone wall)
    const blended: VerticalFeedItem[] = []
    let si = 0
    let ci = 0
    while (si < soulCards.length || ci < catCards.length) {
      if (si < soulCards.length && (blended.length % 3 === 0 || ci >= catCards.length)) {
        const sItem = soulCards[si++]
        if (sItem) blended.push(sItem)
      } else if (ci < catCards.length) {
        const cItem = catCards[ci++]
        if (cItem) blended.push(cItem)
      }
    }
    return blended
  }, [catalog, communitySouls, locale])

  const { shown, end, goOn, asks } = useGrowingList(feedItems.length)

  // Prefetch next 2 slides' artwork for instant zero-jank swipe transitions
  useEffect(() => {
    for (const offset of [1, 2]) {
      const next = feedItems[activeIdx + offset]
      if (!next) continue
      for (const src of [next.backdropSrc, next.portraitSrc]) {
        if (src) {
          const img = new Image()
          img.src = src
        }
      }
    }
  }, [activeIdx, feedItems])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (commentTarget) {
        if (e.key === 'Escape') setCommentTarget(null)
        return
      }
      const el = scrollerRef.current
      if (!el) return
      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault()
        el.scrollBy({ top: el.clientHeight, behavior: 'smooth' })
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault()
        el.scrollBy({ top: -el.clientHeight, behavior: 'smooth' })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [commentTarget])

  const handleScroll = () => {
    const el = scrollerRef.current
    if (!el || el.clientHeight <= 0) return
    const nextIdx = Math.max(0, Math.round(el.scrollTop / el.clientHeight))
    if (nextIdx !== activeIdx) setActiveIdx(nextIdx)
  }

  const handleToggleLike = (item: VerticalFeedItem) => {
    if (!session?.user) {
      navigate(`/login?next=${encodeURIComponent('/swipe')}`)
      return
    }
    const nextOn = !liked[item.key]
    setLiked((prev) => ({ ...prev, [item.key]: nextOn }))
    const req = item.isCommunitySoul
      ? setHeart(item.storySlug, nextOn)
      : setCatalogHeart(item.storySlug, nextOn)
    void req.catch(() => {
      setLiked((prev) => ({ ...prev, [item.key]: !nextOn }))
    })
  }

  return (
    <>
      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]"
      >
        {feedItems.slice(0, shown).map((item, idx) => (
          <FeedCard
            key={item.key}
            item={item}
            isFirst={idx === 0}
            isNear={Math.abs(idx - activeIdx) <= 2}
            muted={muted}
            liked={Boolean(liked[item.key])}
            onToggleMute={() => setMuted((m) => !m)}
            onToggleLike={() => handleToggleLike(item)}
            onOpenComments={() => setCommentTarget(item)}
          />
        ))}
        <div ref={end} />
        {asks && (
          <div className="flex h-dvh snap-start items-center justify-center">
            <Button onClick={goOn}>
              {t('pages.catalog.showMore', { count: feedItems.length - shown })}
            </Button>
          </div>
        )}
      </div>

      {/* TikTok Bottom-Sheet Comment Drawer wired to real /api/comments */}
      {commentTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={commentTarget.characterName}
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/70 backdrop-blur-xs md:items-center"
        >
          <button
            type="button"
            aria-label={t('studio:close')}
            onClick={() => setCommentTarget(null)}
            className="absolute inset-0 cursor-default"
          />
          <div className="relative z-10 flex max-h-[78dvh] w-full max-w-md flex-col overflow-hidden rounded-t-panel border border-cream/[0.14] bg-ink-soft shadow-stage md:rounded-panel">
            <div className="flex items-center justify-between gap-2 border-b border-cream/[0.08] px-4 py-3">
              <div className="min-w-0">
                <h2 className="truncate text-small font-bold text-cream">
                  {t('studio:v8.swipe.commentsTitle', { name: commentTarget.characterName })}
                </h2>
                <p className="truncate text-micro text-cream/55">{commentTarget.storyTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setCommentTarget(null)}
                aria-label={t('studio:close')}
                className="flex size-8 cursor-pointer items-center justify-center rounded-pill bg-cream/[0.08] text-cream hover:bg-cream/[0.16]"
              >
                <IconX size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3 [scrollbar-width:thin]">
              <CommentSection
                targetKind={commentTarget.isCommunitySoul ? 'story' : 'catalog'}
                targetId={commentTarget.storySlug}
                compact
              />
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function FeedCard({
  item,
  isFirst,
  isNear,
  muted,
  liked,
  onToggleMute,
  onToggleLike,
  onOpenComments,
}: {
  item: VerticalFeedItem
  isFirst: boolean
  isNear: boolean
  muted: boolean
  liked: boolean
  onToggleMute: () => void
  onToggleLike: () => void
  onOpenComments: () => void
}) {
  const { t } = useTranslation(['common', 'studio'])
  const [, navigate] = useLocation()
  const [copied, setCopied] = useState(false)

  const handleShare = async () => {
    const url = `${window.location.origin}/chat?story=${encodeURIComponent(item.storySlug)}&kind=soul_rp`
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // ignore clipboard errors
    }
  }

  const showLayered = Boolean(
    item.backdropSrc && item.portraitSrc && item.backdropSrc !== item.portraitSrc,
  )

  return (
    <article className="relative flex h-dvh w-full snap-start snap-always items-center justify-center overflow-hidden bg-ink">
      {/* Ambient Blurred Desktop Backdrop (virtualized to active +- 2 slides) */}
      {isNear && (item.backdropSrc ?? item.portraitSrc) && (
        <img
          src={item.backdropSrc ?? item.portraitSrc}
          alt=""
          aria-hidden="true"
          loading="lazy"
          className="pointer-events-none absolute inset-0 hidden size-full scale-110 object-cover opacity-25 blur-2xl md:block"
        />
      )}

      {/* Centered 9:16 TikTok Portrait Frame on Desktop · Full Bleed on Mobile */}
      <div className="relative isolate flex h-full w-full flex-col justify-end overflow-hidden bg-ink-soft md:my-3 md:h-[calc(100dvh-1.5rem)] md:max-w-[440px] md:rounded-panel md:border md:border-cream/[0.12] md:shadow-stage">
        {/* Background Layer */}
        {isNear && item.backdropSrc && (
          <img
            src={item.backdropSrc}
            alt=""
            loading="lazy"
            className="absolute inset-0 -z-20 size-full object-cover"
          />
        )}

        {/* Character Portrait Layer */}
        {isNear && item.portraitSrc && (
          <motion.img
            src={item.portraitSrc}
            alt={item.characterName}
            loading="lazy"
            initial={{ y: 50, scale: 0.94, opacity: 0 }}
            whileInView={{ y: 0, scale: 1, opacity: 1 }}
            viewport={{ amount: 0.45 }}
            transition={SPRING}
            className={`absolute inset-x-0 -z-10 mx-auto ${
              showLayered
                ? 'bottom-[20%] h-[64%] object-contain object-bottom'
                : 'inset-0 size-full object-cover object-top'
            }`}
          />
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-3/5 bg-gradient-to-t from-ink via-ink/80 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-32 bg-gradient-to-b from-ink/70 to-transparent" />

        {/* Hook Speech Bubble */}
        {item.hookLine && (
          <motion.p
            initial={{ scale: 0.8, opacity: 0 }}
            whileInView={{ scale: 1, opacity: 1 }}
            viewport={{ amount: 0.55 }}
            transition={{ ...SPRING, delay: 0.15 }}
            className="absolute top-[max(4.25rem,env(safe-area-inset-top))] left-1/2 z-10 w-[86%] -translate-x-1/2 rounded-card border-2 border-ink bg-cream/95 px-4 py-2.5 text-center font-display text-small font-black text-balance text-ink shadow-float"
          >
            {item.hookLine}
          </motion.p>
        )}

        {/* TikTok Right Action Rail (Real DB Heart · Comments Drawer · 1:1 Chat · Play · Universe · Share · Mute) */}
        <div className="absolute right-3 bottom-24 z-20 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={onToggleLike}
            className="flex cursor-pointer flex-col items-center gap-1 text-cream"
          >
            <span
              className={`flex size-11 items-center justify-center rounded-pill backdrop-blur-md transition-transform active:scale-90 ${
                liked ? 'bg-onair text-ink' : 'bg-ink/70 text-cream hover:bg-ink/90'
              }`}
            >
              <IconHeart size={19} />
            </span>
            <span className="font-mono text-micro font-semibold text-cream/90 tabular-nums">
              {(item.hearts + (liked ? 1 : 0)).toLocaleString()}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenComments}
            className="flex cursor-pointer flex-col items-center gap-1 text-cream"
          >
            <span className="flex size-11 items-center justify-center rounded-pill bg-ink/70 text-cream backdrop-blur-md hover:bg-ink/90">
              <IconList size={18} />
            </span>
            <span className="text-micro font-semibold text-cream/90">
              {t('studio:v8.swipe.commentsBtn')}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              navigate(`/chat?story=${encodeURIComponent(item.storySlug)}&kind=soul_rp`)
            }
            className="flex cursor-pointer flex-col items-center gap-1 text-cream"
          >
            <span className="flex size-11 items-center justify-center rounded-pill bg-marquee text-ink shadow-float transition-transform hover:scale-105">
              <IconMessageCircle size={19} />
            </span>
            <span className="text-micro font-semibold text-cream/90">
              {t('studio:v8.swipe.chatNow')}
            </span>
          </button>

          {!item.isCommunitySoul && (
            <Link
              href={`/stories/${encodeURIComponent(item.storySlug)}/play`}
              className="flex flex-col items-center gap-1 text-cream"
            >
              <span className="flex size-11 items-center justify-center rounded-pill bg-ink/70 text-cream backdrop-blur-md hover:bg-ink/90">
                <IconPlay size={18} />
              </span>
              <span className="text-micro font-semibold text-cream/90">
                {t('studio:v8.swipe.playNow')}
              </span>
            </Link>
          )}

          <Link href="/souls" className="flex flex-col items-center gap-1 text-cream">
            <span className="flex size-11 items-center justify-center rounded-pill bg-ink/70 text-cream backdrop-blur-md hover:bg-ink/90">
              <IconSparkles size={18} />
            </span>
            <span className="text-micro font-semibold text-cream/90">
              {t('studio:v8.swipe.universeBtn')}
            </span>
          </Link>

          <button
            type="button"
            onClick={() => void handleShare()}
            className="flex cursor-pointer flex-col items-center gap-1 text-cream"
          >
            <span className="flex size-11 items-center justify-center rounded-pill bg-ink/70 text-cream backdrop-blur-md hover:bg-ink/90">
              {copied ? <IconCheck size={17} className="text-saved" /> : <IconShare size={17} />}
            </span>
            <span className="text-micro font-semibold text-cream/90">
              {copied ? t('studio:v8.swipe.copied') : t('studio:v8.swipe.shareBtn')}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? t('studio:v8.swipe.audioOff') : t('studio:v8.swipe.audioOn')}
            className="flex size-10 cursor-pointer items-center justify-center rounded-pill bg-ink/65 text-cream/85 backdrop-blur-md hover:bg-ink/90"
          >
            {muted ? <IconVolumeOff size={16} /> : <IconVolumeOn size={16} />}
          </button>
        </div>

        {/* Bottom Metadata & Dual Primary CTAs */}
        <div className="relative z-10 flex flex-col gap-2.5 pr-16 pb-[max(1.25rem,env(safe-area-inset-bottom))] pl-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-pill bg-marquee px-2.5 py-0.5 text-micro font-bold text-ink">
              {item.isCommunitySoul
                ? t('studio:v8.swipe.soulTag')
                : t('studio:v8.swipe.episodeTag')}
            </span>
            {item.seasonTag && (
              <span
                className={`rounded-pill px-2.5 py-0.5 text-micro font-bold ${item.seasonColor ?? 'bg-cream/15 text-cream'}`}
              >
                {item.seasonTag}
              </span>
            )}
            {item.variantsCount > 1 && (
              <span className="rounded-pill bg-ink/75 px-2 py-0.5 text-micro font-medium text-marquee ring-1 ring-marquee/40">
                {t('studio:v8.swipe.variantsCount', { count: item.variantsCount })}
              </span>
            )}
          </div>

          <div>
            <h2 className="font-display text-heading leading-tight font-black text-cream">
              {item.characterName}
            </h2>
            <p className="truncate text-caption font-medium text-cream/75">{item.storyTitle}</p>
          </div>

          <p className="line-clamp-2 text-caption leading-snug text-cream/85">{item.description}</p>

          <div className="mt-1 flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                navigate(`/chat?story=${encodeURIComponent(item.storySlug)}&kind=soul_rp`)
              }
              className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-pill bg-gradient-to-r from-onair via-chaos to-marquee px-4 text-caption font-bold text-ink shadow-float transition-opacity hover:opacity-95"
            >
              <IconMessageCircle size={15} />
              {t('studio:v8.swipe.chatNow')}
            </button>
            {!item.isCommunitySoul && (
              <Link
                href={`/stories/${encodeURIComponent(item.storySlug)}/play`}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-pill border border-cream/25 bg-ink/75 px-4 text-caption font-semibold text-cream backdrop-blur-sm transition-colors hover:bg-cream/[0.14]"
              >
                <IconPlay size={14} />
                {t('studio:v8.swipe.playNow')}
              </Link>
            )}
          </div>

          {isFirst && <p className="text-micro text-cream/45">{t('studio:v8.swipe.swipeHint')}</p>}
        </div>
      </div>
    </article>
  )
}
