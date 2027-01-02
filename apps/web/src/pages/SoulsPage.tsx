import { assetUrl, hasAsset } from '@ep/assets'
import type { CharacterThread, SoulFlagLevel } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { pickLocalized } from '../components/StageLorePanels.tsx'
import { useCatalog } from '../features/catalog/useCatalog.ts'
import { fetchInbox } from '../features/solo/extrasApi.ts'
import { useSession } from '../lib/auth-client.ts'
import { IconSearch } from '../ui/ExploreIcons.tsx'
import {
  IconCheck,
  IconFlag,
  IconFlame,
  IconHeart,
  IconMapBranch,
  IconMessageCircle,
  IconPlay,
  IconPlus,
  IconShare,
  IconSliders,
  IconSparkles,
  IconX,
} from '../ui/StudioIcons.tsx'

interface PublicSoulVariant {
  storySlug: string
  storyTitle: string
  characterName: string
  greeting: string
  tagline: string
  backdrop?: string | undefined
}

interface PublicSoulItem {
  id: string
  storySlug: string
  title: string
  characterId: string
  characterName: string
  portrait: string
  backdrop?: string | undefined
  tagline: string
  greeting: string
  flag: SoulFlagLevel | 'none'
  rating: string
  tags: string[]
  genre: string
  seasonId?: string | undefined
  plays: number
  hearts: number
  updatedAt: string
  isCommunity: boolean
  variants?: PublicSoulVariant[] | undefined
}

const FLAG_FILTERS = ['all', 'red', 'green', 'yellow', 'white'] as const
const ROLE_FILTERS = [
  'all',
  'romance',
  'fantasy',
  'mystery',
  'horror',
  'campus',
  'tsundere',
  'protective',
  'villain',
  'idol',
] as const
const TIME_WINDOWS = ['today', 'week', 'month', 'all'] as const

const FLAG_DOT: Record<Exclude<SoulFlagLevel, never>, string> = {
  red: 'bg-onair',
  green: 'bg-saved',
  yellow: 'bg-marquee',
  white: 'bg-cream',
}

function resolvePortrait(id?: string): string | undefined {
  if (!id) return undefined
  if (id.startsWith('cas.')) return `/api/assets/${id}`
  if (id.startsWith('/')) return id
  return hasAsset(id) ? assetUrl(id, 512) : undefined
}

function groupRecency(iso?: string): 'today' | 'yesterday' | 'earlier' {
  if (!iso) return 'earlier'
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return 'earlier'
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  if (t >= startOfToday) return 'today'
  if (t >= startOfToday - 86_400_000) return 'yesterday'
  return 'earlier'
}

function SoulCardTile({
  card,
  dense = false,
  onlyOnLabel,
  variantsBadgeLabel,
  onSelect,
}: {
  card: PublicSoulItem
  dense?: boolean | undefined
  onlyOnLabel: string
  variantsBadgeLabel?: string | undefined
  onSelect: (card: PublicSoulItem) => void
}) {
  const portraitSrc = resolvePortrait(card.portrait)
  const backdropSrc = resolvePortrait(card.backdrop)
  const showLayeredBg = Boolean(backdropSrc && portraitSrc && backdropSrc !== portraitSrc)
  const imgSrc = portraitSrc ?? backdropSrc
  return (
    <button
      type="button"
      data-soul-card
      onClick={() => onSelect(card)}
      className={`group flex cursor-pointer flex-col text-left transition-transform duration-150 hover:-translate-y-0.5 ${
        dense ? 'w-38 shrink-0 sm:w-44' : 'w-full'
      }`}
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-card bg-ink-soft ring-1 ring-cream/[0.08] transition-all group-hover:ring-marquee/45">
        {/* Atmospheric Story Backdrop behind transparent character portraits */}
        {showLayeredBg && backdropSrc && (
          <>
            <img
              src={backdropSrc}
              alt=""
              loading="lazy"
              aria-hidden="true"
              className="absolute inset-0 size-full scale-110 object-cover opacity-55 blur-[2px] transition-transform duration-300 group-hover:scale-115"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/35 to-ink/30" />
          </>
        )}
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={card.characterName}
            loading="lazy"
            className={`relative z-10 size-full transition-transform duration-300 group-hover:scale-105 ${
              showLayeredBg ? 'object-contain object-bottom pt-4' : 'object-cover object-top'
            }`}
          />
        ) : (
          <div className="flex size-full items-center justify-center text-cream/25">
            <IconSparkles size={24} />
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-20 bg-gradient-to-t from-ink/95 via-ink/45 to-transparent" />

        {/* Top Badges: Origin + Multi-Persona Stack Count */}
        <div className="absolute inset-x-2 top-2 z-20 flex items-center justify-between gap-1">
          <span className="shrink-0 whitespace-nowrap rounded-pill bg-ink/75 px-2 py-0.5 text-micro font-semibold tracking-tight text-cream/90 backdrop-blur-xs">
            {card.isCommunity ? 'Soul' : onlyOnLabel}
          </span>
          {variantsBadgeLabel && (
            <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-pill bg-marquee/90 px-1.5 py-0.5 text-micro font-bold text-ink shadow-sm">
              <IconSparkles size={9} />
              {variantsBadgeLabel}
            </span>
          )}
        </div>

        {/* Bottom Flag + Rating + Message Count Pill (Khui AI Density) */}
        <div className="absolute inset-x-2 bottom-2 z-20 flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1 rounded-pill bg-ink/75 px-1.5 py-0.5 text-micro font-medium text-cream/85 backdrop-blur-xs">
            {card.flag !== 'none' ? (
              <span className={`size-1.5 rounded-pill ${FLAG_DOT[card.flag]}`} />
            ) : (
              <IconFlag size={9} />
            )}
            <span>{card.rating.toUpperCase()}</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-pill bg-ink/80 px-2 py-0.5 font-mono text-micro font-medium text-cream/90 tabular-nums backdrop-blur-xs">
            <IconMessageCircle size={10} />
            {card.plays > 0 ? card.plays.toLocaleString() : 'NEW'}
          </span>
        </div>
      </div>

      <h3 className="mt-2 truncate text-caption font-semibold text-cream transition-colors group-hover:text-marquee">
        {card.characterName}
      </h3>
      <p className="mt-0.5 line-clamp-2 text-micro leading-snug text-cream/55">
        {card.greeting || card.tagline}
      </p>
    </button>
  )
}

/**
 * Khui-AI-Grade 1:1 Soul Discovery & Chat Hub (`/souls`):
 * - Deep Obsidian surface, crisp 3:4 full-bleed cards, hidden Filter Popover (`🎛`),
 * - Curated Horizontal Shelves (`For You`, `Popular`) + Time Tabs + Full Discovery Grid,
 * - Left Rail with Private/World tabs & Recency Grouping (`Today / Yesterday / Earlier`),
 * - Rich Character Profile Modal before entering `/chat`.
 */
export function SoulsPage() {
  const { t, i18n } = useTranslation(['studio', 'common'])
  const [, navigate] = useLocation()
  const { data: session } = useSession()
  const { catalog } = useCatalog()
  const locale = normalizeLocale(i18n.language)

  const [sort, setSort] = useState<'popular' | 'trending' | 'newest'>('popular')
  const [timeWindow, setTimeWindow] = useState<(typeof TIME_WINDOWS)[number]>('week')
  const [railTab, setRailTab] = useState<'private' | 'worlds'>('private')
  const [search, setSearch] = useState('')
  const [chatSearch, setChatSearch] = useState('')
  const [flagFilter, setFlagFilter] = useState<(typeof FLAG_FILTERS)[number]>('all')
  const [roleFilter, setRoleFilter] = useState<(typeof ROLE_FILTERS)[number]>('all')
  const [filterOpen, setFilterOpen] = useState(false)
  const [communitySouls, setCommunitySouls] = useState<PublicSoulItem[]>([])
  const [threads, setThreads] = useState<CharacterThread[]>([])
  const [selectedCard, setSelectedCard] = useState<PublicSoulItem | null>(null)
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0)
  const [modalTab, setModalTab] = useState<'profile' | 'opening'>('profile')
  const [showRemixMenu, setShowRemixMenu] = useState(false)
  const [copiedSlug, setCopiedSlug] = useState(false)
  const [showCreateMenu, setShowCreateMenu] = useState(false)
  const createMenuRef = useRef<HTMLDivElement>(null)
  const forYouRef = useRef<HTMLDivElement>(null)
  const popularRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    void fetch(`/api/souls?sort=${encodeURIComponent(sort)}`)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((data: { items?: PublicSoulItem[] }) => {
        if (alive && Array.isArray(data.items)) setCommunitySouls(data.items)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [sort])

  useEffect(() => {
    if (!session?.user) {
      setThreads([])
      return
    }
    let alive = true
    void fetchInbox(locale)
      .then((res) => {
        if (alive && res !== 'signedOut') setThreads(res.threads)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [session?.user, locale])

  // All catalog characters grouped into Canonical Stack Cards (1 face = 1 card, multi-story AU variants selectable in modal!)
  const catalogSouls = useMemo<PublicSoulItem[]>(() => {
    const items = catalog?.items ?? []
    const byPortrait = new Map<string, PublicSoulItem>()
    const mapped: PublicSoulItem[] = []
    for (const ep of items) {
      const portraitId = ep.leadAssetId || ep.primaryBackdropId
      const locMeta = ep.localized?.[locale]
      const title = locMeta?.title ?? pickLocalized({ locale, th: ep.titleTh, en: ep.titleEn })
      const hook = locMeta?.hook ?? pickLocalized({ locale, th: ep.hookTh, en: ep.hookEn })
      const leadName = pickLocalized({ locale, th: ep.leadNameTh, en: ep.leadNameEn })
      const leadLine = pickLocalized({ locale, th: ep.leadLineTh, en: ep.leadLineEn })
      const variant: PublicSoulVariant = {
        storySlug: ep.id,
        storyTitle: title,
        characterName: leadName || title,
        greeting: leadLine || hook,
        tagline: hook,
        backdrop: ep.primaryBackdropId,
      }

      const existing = portraitId ? byPortrait.get(portraitId) : undefined
      if (existing) {
        existing.variants = [...(existing.variants ?? []), variant]
        existing.plays += ep.turns ?? 0
        continue
      }

      const flagCycle: SoulFlagLevel[] = ['green', 'red', 'yellow', 'white']
      const inferredTags: string[] = []
      const raw = `${ep.id} ${ep.titleEn} ${ep.hookEn}`.toLowerCase()
      if (/romance|love|velvet|bus|heart/.test(raw)) inferredTags.push('romance')
      if (/astra|villain|magic|palace|fantasy|hero/.test(raw)) inferredTags.push('fantasy')
      if (/crimson|neon|detective|mystery|court/.test(raw)) inferredTags.push('mystery')
      if (/horror|ghost|midnight/.test(raw)) inferredTags.push('horror')
      if (/campus|academy|school|bus/.test(raw)) inferredTags.push('campus')
      if (/villain/.test(raw)) inferredTags.push('villain')
      if (/idol|backstage/.test(raw)) inferredTags.push('idol')
      if (inferredTags.length === 0) inferredTags.push('romance')
      const idx = mapped.length
      const item: PublicSoulItem = {
        id: `cat-${ep.id}`,
        storySlug: ep.id,
        title,
        characterId: ep.id,
        characterName: leadName || title,
        portrait: portraitId,
        backdrop: ep.primaryBackdropId,
        tagline: hook,
        greeting: leadLine || hook,
        flag: flagCycle[idx % flagCycle.length] ?? 'green',
        rating: 'pg',
        tags: inferredTags,
        genre: inferredTags[0] ?? 'romance',
        seasonId: ep.seasonId,
        plays: ep.turns ?? 0,
        hearts: 0,
        updatedAt: '2026-01-01T00:00:00Z',
        isCommunity: false,
        variants: [variant],
      }
      if (portraitId) byPortrait.set(portraitId, item)
      mapped.push(item)
    }
    return mapped
  }, [catalog?.items, locale])

  // Real Universe / Story Packs for the Left Rail `จักรวาล` tab
  const universePacks = useMemo(() => {
    const seasons = catalog?.seasons ?? []
    const q = chatSearch.trim().toLowerCase()
    const packs = seasons
      .map((season) => {
        const name = pickLocalized({ locale, th: season.titleTh, en: season.titleEn })
        const members = catalogSouls.filter((s) => s.seasonId === season.id)
        return { id: season.id, name, members }
      })
      .filter((p) => p.members.length > 0)
    if (!q) return packs
    return packs.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.members.some((m) => m.characterName.toLowerCase().includes(q)),
    )
  }, [catalog?.seasons, catalogSouls, locale, chatSearch])

  const allSouls = useMemo(() => {
    const merged = [...communitySouls, ...catalogSouls]
    const q = search.trim().toLowerCase()
    const filtered = merged.filter((item) => {
      if (flagFilter !== 'all' && item.flag !== flagFilter) return false
      if (
        roleFilter !== 'all' &&
        !item.tags.some((tg) => tg.toLowerCase().includes(roleFilter)) &&
        item.genre.toLowerCase() !== roleFilter
      ) {
        return false
      }
      if (q) {
        const hay =
          `${item.characterName} ${item.title} ${item.tagline} ${item.tags.join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
    if (sort === 'newest') {
      return [...filtered].sort((a, b) => Number(b.isCommunity) - Number(a.isCommunity))
    }
    if (sort === 'trending') {
      return [...filtered].sort((a, b) => b.hearts + b.plays - (a.hearts + a.plays))
    }
    // Prioritize Standalone Community Souls on tie / top showcase, then plays
    return [...filtered].sort(
      (a, b) => Number(b.isCommunity) - Number(a.isCommunity) || b.plays - a.plays,
    )
  }, [communitySouls, catalogSouls, search, flagFilter, roleFilter, sort])

  const forYouShelf = useMemo(() => {
    const offset =
      timeWindow === 'today' ? 0 : timeWindow === 'week' ? 2 : timeWindow === 'month' ? 4 : 0
    return [...allSouls.slice(offset), ...allSouls.slice(0, offset)].slice(0, 12)
  }, [allSouls, timeWindow])

  const popularShelf = useMemo(
    () => [...allSouls].sort((a, b) => b.plays - a.plays).slice(0, 12),
    [allSouls],
  )

  const activeFilterCount = (flagFilter !== 'all' ? 1 : 0) + (roleFilter !== 'all' ? 1 : 0)
  const isFiltering = Boolean(search.trim()) || activeFilterCount > 0

  const groupedThreads = useMemo(() => {
    const q = chatSearch.trim().toLowerCase()
    const list = threads
      .filter((th) => {
        if (railTab === 'private' && th.threadKind === 'episode_dm') return false
        if (railTab === 'worlds' && th.threadKind === 'soul_rp') return false
        if (!q) return true
        return `${th.characterName} ${th.storyTitle}`.toLowerCase().includes(q)
      })
      .slice(0, 16)
    const buckets: Record<'today' | 'yesterday' | 'earlier', CharacterThread[]> = {
      today: [],
      yesterday: [],
      earlier: [],
    }
    for (const item of list) {
      buckets[groupRecency(item.updatedAt)].push(item)
    }
    return buckets
  }, [threads, chatSearch, railTab])

  const openSoulChat = (storySlug: string) => {
    setSelectedCard(null)
    navigate(`/chat?story=${encodeURIComponent(storySlug)}&kind=soul_rp`)
  }

  const scrollRow = (ref: React.RefObject<HTMLDivElement | null>, dir: -1 | 1) => {
    ref.current?.scrollBy({ left: dir * 520, behavior: 'smooth' })
  }

  const shareSoul = async (card: PublicSoulItem) => {
    const url = `${window.location.origin}/chat?story=${encodeURIComponent(card.storySlug)}&kind=soul_rp`
    try {
      await navigator.clipboard.writeText(url)
      setCopiedSlug(true)
      window.setTimeout(() => setCopiedSlug(false), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  useEffect(() => {
    if (!showCreateMenu) return
    const onPointerDown = (e: MouseEvent) => {
      if (createMenuRef.current && !createMenuRef.current.contains(e.target as Node)) {
        setShowCreateMenu(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCreateMenu(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [showCreateMenu])

  const onlyOnLabel = t('studio:v7.souls.onlyOnEp')

  return (
    <div className="min-h-dvh bg-ink font-sans text-cream">
      <div className="mx-auto flex w-full max-w-[1480px] flex-col lg:flex-row">
        {/* Khui-AI-Style Left Chat & Create Rail */}
        <aside className="flex w-full shrink-0 flex-col gap-3 border-b border-cream/[0.08] bg-ink-soft/45 px-3.5 py-4 lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] lg:w-64 lg:border-r lg:border-b-0">
          <div ref={createMenuRef} className="relative">
            <button
              type="button"
              aria-expanded={showCreateMenu}
              aria-haspopup="menu"
              onClick={() => setShowCreateMenu((v) => !v)}
              className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-cream font-semibold text-caption text-ink transition-opacity hover:opacity-90"
            >
              <IconPlus size={15} />
              <span>{t('studio:v6.soulsCreateBtn')}</span>
              <span aria-hidden="true" className="text-micro opacity-65">
                ▾
              </span>
            </button>
            {showCreateMenu && (
              <div
                role="menu"
                className="absolute inset-x-0 z-40 mt-2 flex flex-col gap-1 rounded-card border border-cream/15 bg-ink-soft p-2 shadow-xl"
              >
                <Link
                  role="menuitem"
                  href="/create/new?kind=soul"
                  onClick={() => setShowCreateMenu(false)}
                  className="flex items-start gap-2 rounded-md p-2 text-left transition-colors hover:bg-cream/[0.08]"
                >
                  <IconSliders size={15} className="mt-0.5 shrink-0 text-marquee" />
                  <span className="flex flex-col gap-0.5">
                    <span className="text-caption font-semibold text-cream">
                      {t('studio:v7.createMenu.soulTitle')}
                    </span>
                    <span className="text-micro text-cream/60">
                      {t('studio:v7.createMenu.soulDesc')}
                    </span>
                  </span>
                </Link>
                <Link
                  role="menuitem"
                  href="/create?kind=soul"
                  onClick={() => setShowCreateMenu(false)}
                  className="flex items-start gap-2 rounded-md p-2 text-left transition-colors hover:bg-cream/[0.08]"
                >
                  <IconSparkles size={15} className="mt-0.5 shrink-0 text-marquee" />
                  <span className="flex flex-col gap-0.5">
                    <span className="text-caption font-semibold text-cream">
                      {t('studio:v7.createMenu.soulAiTitle')}
                    </span>
                    <span className="text-micro text-cream/60">
                      {t('studio:v7.createMenu.soulAiDesc')}
                    </span>
                  </span>
                </Link>
              </div>
            )}
          </div>

          {/* Segmented Private vs Worlds Chat Switcher */}
          <div className="grid grid-cols-2 rounded-md bg-cream/[0.05] p-0.5 text-micro font-semibold">
            <button
              type="button"
              onClick={() => setRailTab('private')}
              className={`cursor-pointer rounded-sm py-1.5 transition-colors ${
                railTab === 'private'
                  ? 'bg-cream/[0.14] text-cream'
                  : 'text-cream/55 hover:text-cream'
              }`}
            >
              {t('studio:v6.soulsPrivateChats')}
            </button>
            <button
              type="button"
              onClick={() => setRailTab('worlds')}
              className={`cursor-pointer rounded-sm py-1.5 transition-colors ${
                railTab === 'worlds'
                  ? 'bg-cream/[0.14] text-cream'
                  : 'text-cream/55 hover:text-cream'
              }`}
            >
              {t('studio:v7.souls.tabWorlds')}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <IconSearch className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-cream/40" />
              <input
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
                placeholder={t('studio:v6.soulsSearchChats')}
                className="h-8 w-full rounded-pill bg-cream/[0.06] pr-3 pl-8 text-micro text-cream placeholder:text-cream/40 focus:ring-1 focus:ring-marquee/60 focus:outline-none"
              />
            </div>
            <Link
              href="/chat"
              title={t('studio:v6.soulsOpenAllChats')}
              className="inline-flex h-8 shrink-0 items-center rounded-pill bg-cream/[0.06] px-2.5 text-micro text-cream/70 transition-colors hover:bg-cream/[0.12] hover:text-cream"
            >
              {t('studio:v6.soulsOpenAllChats')}
            </Link>
          </div>

          {/* Recency-Grouped Personal Chat History OR Real Universe Cast Packs */}
          <div className="flex max-h-56 flex-col gap-2.5 overflow-y-auto lg:max-h-none lg:flex-1 [scrollbar-width:thin]">
            {railTab === 'worlds' ? (
              universePacks.length === 0 ? (
                <p className="rounded-md bg-cream/[0.03] p-3 text-micro text-cream/45">
                  {t('studio:v8.souls.worldsEmpty')}
                </p>
              ) : (
                universePacks.map((pack) => (
                  <div
                    key={pack.id}
                    className="flex flex-col gap-2 rounded-md border border-cream/[0.07] bg-cream/[0.03] p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-caption font-semibold text-cream">
                        {pack.name}
                      </span>
                      <span className="shrink-0 rounded-pill bg-marquee/15 px-1.5 py-0.5 font-mono text-micro text-marquee">
                        {t('studio:v8.souls.worldsCount', { count: pack.members.length })}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {pack.members.slice(0, 6).map((member) => {
                        const av = resolvePortrait(member.portrait)
                        return (
                          <button
                            key={member.id}
                            type="button"
                            onClick={() => {
                              setModalTab('profile')
                              setSelectedVariantIdx(0)
                              setShowRemixMenu(false)
                              setSelectedCard(member)
                            }}
                            className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-pill bg-ink/80 py-0.5 pr-2 pl-0.5 text-micro text-cream/85 ring-1 ring-cream/10 transition-colors hover:bg-cream/[0.12] hover:text-cream"
                          >
                            {av ? (
                              <img
                                src={av}
                                alt=""
                                loading="lazy"
                                className="size-5 rounded-pill object-cover object-top"
                              />
                            ) : (
                              <span className="size-5 rounded-pill bg-marquee/20" />
                            )}
                            <span className="truncate">{member.characterName}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))
              )
            ) : threads.length === 0 ? (
              <p className="rounded-md bg-cream/[0.03] p-3 text-micro text-cream/45">
                {session?.user
                  ? t('studio:v6.soulsNoChatsYet')
                  : t('studio:v6.soulsSignInToSeeChats')}
              </p>
            ) : (
              (['today', 'yesterday', 'earlier'] as const).map((bucket) => {
                const items = groupedThreads[bucket]
                if (items.length === 0) return null
                const labelKey =
                  bucket === 'today'
                    ? 'studio:v7.souls.groupToday'
                    : bucket === 'yesterday'
                      ? 'studio:v7.souls.groupYesterday'
                      : 'studio:v7.souls.groupEarlier'
                return (
                  <div key={bucket} className="flex flex-col gap-1">
                    <span className="px-2 text-micro font-medium text-cream/40">{t(labelKey)}</span>
                    {items.map((th) => {
                      const avatar = resolvePortrait(th.portrait)
                      return (
                        <button
                          key={th.story}
                          type="button"
                          onClick={() => openSoulChat(th.story)}
                          className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-cream/[0.07]"
                        >
                          {avatar ? (
                            <img
                              src={avatar}
                              alt=""
                              loading="lazy"
                              className="size-8 shrink-0 rounded-pill object-cover object-top"
                            />
                          ) : (
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-pill bg-marquee/15 text-marquee">
                              <IconMessageCircle size={14} />
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-caption font-semibold text-cream">
                              {th.characterName}
                            </p>
                            <p className="truncate text-micro text-cream/45">
                              {th.messages.at(-1)?.body ?? th.storyTitle}
                            </p>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )
              })
            )}
          </div>
        </aside>

        {/* Main Khui-AI Curated Discovery Feed */}
        <main className="flex min-w-0 flex-1 flex-col gap-6 px-4 pt-5 pb-24 sm:px-6 lg:pb-14">
          {/* Row 1: Category / Sort Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['popular', IconMessageCircle, t('studio:v6.soulsSortPopular')],
                ['trending', IconFlame, t('studio:v6.soulsSortTrending')],
                ['newest', IconSparkles, t('studio:v6.soulsSortNewest')],
              ] as const
            ).map(([id, Icon, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSort(id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-pill px-4 py-1.5 text-caption font-semibold transition-colors ${
                  sort === id
                    ? 'bg-gradient-to-r from-onair to-marquee text-ink'
                    : 'bg-cream/[0.06] text-cream/70 hover:bg-cream/[0.1] hover:text-cream'
                }`}
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
          </div>

          {/* Row 2: Compact Filter Trigger + Single Search Bar + Swipe CTA (No 2-Row Filter Clutter!) */}
          <div className="relative flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setFilterOpen((v) => !v)}
              aria-expanded={filterOpen}
              className={`inline-flex h-11 cursor-pointer items-center gap-2 rounded-pill border px-3.5 text-caption font-medium transition-colors ${
                filterOpen || activeFilterCount > 0
                  ? 'border-marquee/60 bg-marquee/15 text-marquee'
                  : 'border-cream/[0.1] bg-cream/[0.05] text-cream/75 hover:bg-cream/[0.1] hover:text-cream'
              }`}
            >
              <IconSliders size={15} />
              <span>{t('studio:v7.souls.filterBtn')}</span>
              {activeFilterCount > 0 && (
                <span className="rounded-pill bg-marquee px-1.5 py-0.2 text-micro font-bold text-ink">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <div className="relative min-w-52 flex-1">
              <IconSearch className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-cream/40" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('studio:v6.soulsSearchPlaceholder')}
                className="h-11 w-full rounded-pill border border-cream/[0.1] bg-cream/[0.04] pr-4 pl-10 text-small text-cream placeholder:text-cream/40 focus:border-marquee/60 focus:outline-none"
              />
            </div>

            <Link
              href="/swipe"
              className="inline-flex h-11 items-center gap-2 rounded-pill bg-gradient-to-r from-onair via-chaos to-marquee px-4 text-caption font-semibold text-ink transition-opacity hover:opacity-95"
            >
              <IconSparkles size={15} />
              {t('studio:v6.soulsSwipeBtn')}
            </Link>

            {/* Clean Popover Filter Panel (Flag 4 Colors + Role/Genre) */}
            {filterOpen && (
              <div className="absolute top-full left-0 z-30 mt-2 flex w-full max-w-2xl flex-col gap-3 rounded-card border border-cream/[0.14] bg-ink-soft p-4 shadow-stage">
                <div className="flex items-center justify-between">
                  <span className="text-caption font-semibold text-cream">
                    {t('studio:v7.souls.filterBtn')}
                  </span>
                  <div className="flex items-center gap-2">
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setFlagFilter('all')
                          setRoleFilter('all')
                        }}
                        className="cursor-pointer text-micro text-marquee hover:underline"
                      >
                        {t('studio:v7.souls.filterReset')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setFilterOpen(false)}
                      aria-label={t('studio:close')}
                      className="cursor-pointer rounded-sm p-1 text-cream/60 hover:text-cream"
                    >
                      <IconX size={14} />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-micro font-medium text-cream/50">
                    {t('studio:v6.soulsFilterFlag')}:
                  </span>
                  {FLAG_FILTERS.map((fl) => (
                    <button
                      key={fl}
                      type="button"
                      onClick={() => setFlagFilter(fl)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-pill px-2.5 py-1 text-micro font-medium transition-colors ${
                        flagFilter === fl
                          ? 'bg-cream text-ink'
                          : 'bg-cream/[0.06] text-cream/75 hover:bg-cream/[0.12]'
                      }`}
                    >
                      {fl !== 'all' && <span className={`size-2 rounded-pill ${FLAG_DOT[fl]}`} />}
                      {t(`studio:v6.soulsFlag.${fl}`)}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-micro font-medium text-cream/50">
                    {t('studio:v6.soulsFilterRole')}:
                  </span>
                  {ROLE_FILTERS.map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setRoleFilter(role)}
                      className={`cursor-pointer rounded-pill px-2.5 py-1 text-micro font-medium transition-colors ${
                        roleFilter === role
                          ? 'bg-marquee text-ink'
                          : 'bg-cream/[0.06] text-cream/75 hover:bg-cream/[0.12]'
                      }`}
                    >
                      {t(`studio:v6.soulsRole.${role}`)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Curated Horizontal Shelves (Khui AI Feed Style — shown when not actively searching/filtering) */}
          {!isFiltering && allSouls.length > 0 && (
            <>
              <section className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="inline-flex items-center gap-1.5 text-lead font-bold text-cream">
                      <IconSparkles size={16} className="text-marquee" />
                      {t('studio:v7.souls.shelfForYou')}
                    </h2>
                    <div className="flex items-center gap-1">
                      {TIME_WINDOWS.map((win) => (
                        <button
                          key={win}
                          type="button"
                          onClick={() => setTimeWindow(win)}
                          className={`cursor-pointer rounded-pill px-2.5 py-1 text-micro font-medium transition-colors ${
                            timeWindow === win
                              ? 'bg-cream/[0.14] text-marquee'
                              : 'text-cream/45 hover:text-cream/80'
                          }`}
                        >
                          {t(
                            `studio:v7.souls.time${win.charAt(0).toUpperCase()}${win.slice(1)}` as never,
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="hidden items-center gap-1 sm:flex">
                    <button
                      type="button"
                      aria-label="Scroll left"
                      onClick={() => scrollRow(forYouRef, -1)}
                      className="flex size-8 cursor-pointer items-center justify-center rounded-pill bg-cream/[0.06] text-cream/70 hover:bg-cream/[0.14] hover:text-cream"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      aria-label="Scroll right"
                      onClick={() => scrollRow(forYouRef, 1)}
                      className="flex size-8 cursor-pointer items-center justify-center rounded-pill bg-cream/[0.06] text-cream/70 hover:bg-cream/[0.14] hover:text-cream"
                    >
                      ›
                    </button>
                  </div>
                </div>

                <div
                  ref={forYouRef}
                  className="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:none]"
                >
                  {forYouShelf.map((card) => (
                    <SoulCardTile
                      key={`fy-${card.id}`}
                      card={card}
                      dense
                      onlyOnLabel={onlyOnLabel}
                      onSelect={(c) => {
                        setModalTab('profile')
                        setSelectedCard(c)
                      }}
                    />
                  ))}
                </div>
              </section>

              <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-1.5 text-lead font-bold text-cream">
                    <IconFlame size={16} className="text-onair" />
                    {t('studio:v7.souls.shelfPopular')}
                  </h2>
                  <div className="hidden items-center gap-1 sm:flex">
                    <button
                      type="button"
                      aria-label="Scroll left"
                      onClick={() => scrollRow(popularRef, -1)}
                      className="flex size-8 cursor-pointer items-center justify-center rounded-pill bg-cream/[0.06] text-cream/70 hover:bg-cream/[0.14] hover:text-cream"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      aria-label="Scroll right"
                      onClick={() => scrollRow(popularRef, 1)}
                      className="flex size-8 cursor-pointer items-center justify-center rounded-pill bg-cream/[0.06] text-cream/70 hover:bg-cream/[0.14] hover:text-cream"
                    >
                      ›
                    </button>
                  </div>
                </div>

                <div
                  ref={popularRef}
                  className="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:none]"
                >
                  {popularShelf.map((card) => (
                    <SoulCardTile
                      key={`pop-${card.id}`}
                      card={card}
                      dense
                      onlyOnLabel={onlyOnLabel}
                      variantsBadgeLabel={
                        (card.variants?.length ?? 0) > 1
                          ? t('studio:v8.souls.variantsBadge', {
                              count: card.variants?.length ?? 1,
                            })
                          : undefined
                      }
                      onSelect={(c) => {
                        setModalTab('profile')
                        setSelectedVariantIdx(0)
                        setShowRemixMenu(false)
                        setSelectedCard(c)
                      }}
                    />
                  ))}
                </div>
              </section>
            </>
          )}

          {/* Full Dense Grid (All Souls or Filtered Results) */}
          <section className="flex flex-col gap-3">
            <h2 className="text-small font-semibold text-cream/80">
              {t('studio:v7.souls.shelfAll')} ({allSouls.length})
            </h2>
            {allSouls.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-card border border-cream/[0.08] bg-cream/[0.02] py-16 text-center">
                <p className="text-small text-cream/65">{t('studio:v6.soulsEmpty')}</p>
                <Link
                  href="/create?kind=soul"
                  className="inline-flex items-center gap-1.5 rounded-pill bg-marquee px-4 py-2 text-caption font-semibold text-ink hover:opacity-95"
                >
                  <IconPlus size={14} />
                  {t('studio:v6.soulsCreateBtn')}
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {allSouls.map((card) => (
                  <SoulCardTile
                    key={card.id}
                    card={card}
                    onlyOnLabel={onlyOnLabel}
                    variantsBadgeLabel={
                      (card.variants?.length ?? 0) > 1
                        ? t('studio:v8.souls.variantsBadge', {
                            count: card.variants?.length ?? 1,
                          })
                        : undefined
                    }
                    onSelect={(c) => {
                      setModalTab('profile')
                      setSelectedVariantIdx(0)
                      setShowRemixMenu(false)
                      setSelectedCard(c)
                    }}
                  />
                ))}
              </div>
            )}
          </section>
        </main>
      </div>

      {/* Khui-AI-Style Character Universe & Multi-Persona Modal (Inspect before entering /chat) */}
      {selectedCard &&
        (() => {
          const variants = selectedCard.variants ?? []
          const activeVariant = variants[selectedVariantIdx] ?? null
          const activeSlug = activeVariant?.storySlug ?? selectedCard.storySlug
          const activeTitle = activeVariant?.storyTitle ?? selectedCard.title
          const activeTagline = activeVariant?.tagline ?? selectedCard.tagline
          const activeGreeting = activeVariant?.greeting ?? selectedCard.greeting
          const activeBgSrc = resolvePortrait(activeVariant?.backdrop ?? selectedCard.backdrop)
          const activePortraitSrc = resolvePortrait(selectedCard.portrait)
          const showModalLayeredBg = Boolean(
            activeBgSrc && activePortraitSrc && activeBgSrc !== activePortraitSrc,
          )
          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={selectedCard.characterName}
              className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm"
            >
              <button
                type="button"
                aria-label={t('studio:close')}
                onClick={() => setSelectedCard(null)}
                className="absolute inset-0 cursor-default"
              />
              <div className="relative z-10 flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-panel border border-cream/[0.14] bg-ink-soft shadow-stage">
                {/* Layered Hero Artwork (Story Backdrop + Character Portrait) */}
                <div className="relative h-64 w-full shrink-0 overflow-hidden bg-ink-soft">
                  {showModalLayeredBg && activeBgSrc && (
                    <img
                      src={activeBgSrc}
                      alt=""
                      aria-hidden="true"
                      className="absolute inset-0 size-full scale-105 object-cover opacity-60 blur-[2px]"
                    />
                  )}
                  {(activePortraitSrc ?? activeBgSrc) && (
                    <img
                      src={activePortraitSrc ?? activeBgSrc}
                      alt={selectedCard.characterName}
                      className={`relative z-10 size-full ${
                        showModalLayeredBg
                          ? 'object-contain object-bottom pt-4'
                          : 'object-cover object-top'
                      }`}
                    />
                  )}
                  <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-ink-soft via-ink-soft/35 to-ink/40" />

                  {/* Top Controls */}
                  <div className="absolute inset-x-3 top-3 z-20 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setSelectedCard(null)}
                      aria-label={t('studio:close')}
                      className="flex size-8 cursor-pointer items-center justify-center rounded-pill bg-ink/65 text-cream backdrop-blur-xs hover:bg-ink/85"
                    >
                      <IconX size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void shareSoul({ ...selectedCard, storySlug: activeSlug })}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-pill bg-ink/65 px-3 text-micro font-medium text-cream backdrop-blur-xs hover:bg-ink/85"
                    >
                      {copiedSlug ? (
                        <IconCheck size={13} className="text-saved" />
                      ) : (
                        <IconShare size={13} />
                      )}
                      {copiedSlug ? t('studio:v7.souls.modalCopied') : ''}
                    </button>
                  </div>

                  {/* Character Title Overlay */}
                  <div className="absolute inset-x-4 bottom-3 z-20">
                    <h2 className="text-heading font-bold text-cream">
                      {selectedCard.characterName}
                    </h2>
                    <p className="truncate text-caption text-cream/75">{activeTitle}</p>
                  </div>
                </div>

                {/* Body */}
                <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 pt-3 pb-24 [scrollbar-width:thin]">
                  {activeTagline && (
                    <p className="rounded-md bg-cream/[0.06] px-3.5 py-2.5 text-center text-caption text-cream/90">
                      {activeTagline}
                    </p>
                  )}

                  {/* Visual Multi-Persona / Episode Scenario Cards with Backdrop Thumbnail & Dual Attribution */}
                  {variants.length > 1 && (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-micro font-semibold text-marquee">
                          {t('studio:v8.souls.modalVariants', { count: variants.length })}
                        </span>
                        <span className="text-micro text-cream/45">
                          {t('studio:v8.souls.dualCreditHint')}
                        </span>
                      </div>
                      <div className="flex gap-2 overflow-x-auto pb-1.5 [scrollbar-width:thin]">
                        {variants.map((v, vIdx) => {
                          const thumbSrc = resolvePortrait(v.backdrop)
                          const isSel = selectedVariantIdx === vIdx
                          return (
                            <button
                              key={v.storySlug}
                              type="button"
                              onClick={() => setSelectedVariantIdx(vIdx)}
                              className={`group flex w-44 shrink-0 cursor-pointer flex-col overflow-hidden rounded-md border text-left transition-all ${
                                isSel
                                  ? 'border-marquee bg-marquee/[0.1] ring-1 ring-marquee'
                                  : 'border-cream/[0.1] bg-cream/[0.03] hover:border-cream/30'
                              }`}
                            >
                              <div className="relative h-20 w-full overflow-hidden bg-ink">
                                {thumbSrc ? (
                                  <img
                                    src={thumbSrc}
                                    alt=""
                                    loading="lazy"
                                    className="size-full object-cover transition-transform duration-200 group-hover:scale-105"
                                  />
                                ) : (
                                  <div className="flex size-full items-center justify-center text-cream/25">
                                    <IconSparkles size={16} />
                                  </div>
                                )}
                                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/90 via-transparent to-transparent" />
                                <span className="absolute right-1.5 bottom-1 rounded-pill bg-ink/80 px-1.5 py-0.5 text-micro font-medium text-cream/85">
                                  {vIdx === 0
                                    ? t('studio:v8.souls.originBadge')
                                    : t('studio:v8.souls.spinoffBadge')}
                                </span>
                              </div>
                              <div className="flex flex-col gap-0.5 p-2">
                                <span className="truncate text-micro font-semibold text-cream">
                                  {v.storyTitle}
                                </span>
                                <span className="line-clamp-1 text-micro text-cream/55">
                                  {v.greeting || v.tagline}
                                </span>
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* Dual Attribution Line (Character Origin + Selected Story Creator) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-cream/[0.07] bg-cream/[0.025] px-3 py-2 text-micro text-cream/65">
                    <span>
                      {t('studio:v8.souls.assetCredit')}{' '}
                      <strong className="text-cream">
                        {selectedCard.isCommunity ? '@creator' : 'Excuse Podium'}
                      </strong>
                    </span>
                    <span>
                      {t('studio:v8.souls.storyCredit')}{' '}
                      <strong className="text-marquee">{activeTitle}</strong>
                    </span>
                  </div>

                  {/* Tags */}
                  <div className="flex flex-wrap gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-pill bg-cream/[0.08] px-2.5 py-0.5 text-micro text-cream/85">
                      {selectedCard.flag !== 'none' && (
                        <span className={`size-1.5 rounded-pill ${FLAG_DOT[selectedCard.flag]}`} />
                      )}
                      {selectedCard.flag !== 'none'
                        ? t(`studio:v6.soulsFlag.${selectedCard.flag}`)
                        : selectedCard.rating.toUpperCase()}
                    </span>
                    {selectedCard.tags.slice(0, 6).map((tg) => (
                      <span
                        key={tg}
                        className="rounded-pill bg-cream/[0.06] px-2.5 py-0.5 text-micro text-cream/70"
                      >
                        #{tg}
                      </span>
                    ))}
                  </div>

                  {/* 3-Column Stats Strip */}
                  <div className="grid grid-cols-3 divide-x divide-cream/[0.08] rounded-md bg-cream/[0.03] py-2.5 text-center">
                    <div>
                      <p className="text-micro text-cream/50">
                        {t('studio:v7.souls.modalStatTurns')}
                      </p>
                      <p className="font-mono text-small font-bold text-cream tabular-nums">
                        {selectedCard.plays.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-micro text-cream/50">
                        {t('studio:v7.souls.modalStatHearts')}
                      </p>
                      <p className="inline-flex items-center gap-1 font-mono text-small font-bold text-cream tabular-nums">
                        <IconHeart size={12} className="text-onair" />
                        {selectedCard.hearts.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-micro text-cream/50">
                        {t('studio:v7.souls.modalStatRating')}
                      </p>
                      <p className="font-mono text-small font-bold text-cream">
                        {selectedCard.rating.toUpperCase()}
                      </p>
                    </div>
                  </div>

                  {/* Profile vs Opening Scene Tabs */}
                  <div className="flex gap-2 border-b border-cream/[0.08] pb-2">
                    <button
                      type="button"
                      onClick={() => setModalTab('profile')}
                      className={`cursor-pointer rounded-pill px-3 py-1 text-caption font-semibold transition-colors ${
                        modalTab === 'profile'
                          ? 'bg-gradient-to-r from-onair to-marquee text-ink'
                          : 'bg-cream/[0.06] text-cream/65 hover:text-cream'
                      }`}
                    >
                      {t('studio:v7.souls.modalProfile')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalTab('opening')}
                      className={`cursor-pointer rounded-pill px-3 py-1 text-caption font-semibold transition-colors ${
                        modalTab === 'opening'
                          ? 'bg-gradient-to-r from-onair to-marquee text-ink'
                          : 'bg-cream/[0.06] text-cream/65 hover:text-cream'
                      }`}
                    >
                      {t('studio:v7.souls.modalOpening')}
                    </button>
                  </div>

                  <div className="rounded-md bg-cream/[0.03] p-3.5 text-small leading-relaxed text-cream/85">
                    {modalTab === 'profile'
                      ? activeTagline || activeGreeting
                      : activeGreeting || activeTagline}
                  </div>

                  {/* 2-Way Character Remix / Spin-Off Drawer */}
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowRemixMenu((v) => !v)}
                      className="inline-flex w-fit cursor-pointer items-center gap-1.5 text-micro font-medium text-cream/65 hover:text-marquee"
                    >
                      <IconMapBranch size={13} />
                      <span>{t('studio:v8.souls.modalRemixBtn')}</span>
                    </button>
                    {showRemixMenu && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <Link
                          href="/create/new?kind=soul"
                          onClick={() => setSelectedCard(null)}
                          className="rounded-md border border-cream/12 bg-cream/[0.04] px-2.5 py-2 text-center text-micro font-medium text-cream hover:border-marquee/60"
                        >
                          {t('studio:v8.souls.modalRemixSoul')}
                        </Link>
                        <Link
                          href={`/create/new?from=${encodeURIComponent(activeSlug)}`}
                          onClick={() => setSelectedCard(null)}
                          className="rounded-md border border-cream/12 bg-cream/[0.04] px-2.5 py-2 text-center text-micro font-medium text-cream hover:border-marquee/60"
                        >
                          {t('studio:v8.souls.modalRemixEpisode')}
                        </Link>
                      </div>
                    )}
                  </div>
                </div>

                {/* Sticky Bottom Actions: Play Episode + Start 1:1 Chat */}
                <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 border-t border-cream/[0.08] bg-ink-soft/95 px-4 py-3 backdrop-blur-md">
                  {!selectedCard.isCommunity && (
                    <Link
                      href={`/stories/${encodeURIComponent(activeSlug)}/play`}
                      onClick={() => setSelectedCard(null)}
                      className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-pill border border-cream/20 bg-cream/[0.06] px-4 text-caption font-semibold text-cream transition-colors hover:bg-cream/[0.14]"
                    >
                      <IconPlay size={14} />
                      {t('studio:v8.souls.modalPlayEpisode')}
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => openSoulChat(activeSlug)}
                    className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-pill bg-gradient-to-r from-onair via-chaos to-marquee font-semibold text-small text-ink shadow-float transition-opacity hover:opacity-95"
                  >
                    <IconMessageCircle size={16} />
                    {t('studio:v7.souls.modalStartChat')}
                  </button>
                </div>
              </div>
            </div>
          )
        })()}
    </div>
  )
}
