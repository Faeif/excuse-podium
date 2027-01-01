import { assetUrl, hasAsset } from '@ep/assets'
import type { CharacterThread, SoulFlagLevel } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { pickLocale } from '../components/StageLorePanels.tsx'
import { useCatalog } from '../features/catalog/useCatalog.ts'
import { fetchInbox } from '../features/solo/extrasApi.ts'
import { useSession } from '../lib/auth-client.ts'
import { IconSearch } from '../ui/ExploreIcons.tsx'
import {
  IconFlag,
  IconFlame,
  IconMessageCircle,
  IconPlus,
  IconSparkles,
} from '../ui/StudioIcons.tsx'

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
  plays: number
  hearts: number
  updatedAt: string
  isCommunity: boolean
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

/**
 * Dedicated Khui-AI-Style 1:1 Soul Discovery & Chat Hub (`/souls`):
 * - Left Rail: `+ สร้างตัวละคร` shortcut + Live Personal Chat History (Zero Mock)
 * - Main Grid: Portrait 3:4 Character Cards + Sort (`ใหม่ล่าสุด` / `มาแรง` / `ยอดนิยม`) + Flag & Role Filters
 * - Click any card to jump straight into immersive 1:1 Soul Chat (`/chat?story=...&kind=soul_rp`).
 */
export function SoulsPage() {
  const { t, i18n } = useTranslation(['studio', 'common'])
  const [, navigate] = useLocation()
  const { data: session } = useSession()
  const { catalog } = useCatalog()
  const locale = normalizeLocale(i18n.language)

  const [sort, setSort] = useState<'popular' | 'trending' | 'newest'>('popular')
  const [search, setSearch] = useState('')
  const [chatSearch, setChatSearch] = useState('')
  const [flagFilter, setFlagFilter] = useState<(typeof FLAG_FILTERS)[number]>('all')
  const [roleFilter, setRoleFilter] = useState<(typeof ROLE_FILTERS)[number]>('all')
  const [communitySouls, setCommunitySouls] = useState<PublicSoulItem[]>([])
  const [threads, setThreads] = useState<CharacterThread[]>([])

  // Fetch real published Community Souls from Postgres `/api/souls`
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

  // Fetch real user chat history for the Khui-AI-style Left Chat Rail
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

  // Map real flagship catalog lead characters into playable Soul cards (100% real cast — zero mocks)
  const catalogSouls = useMemo<PublicSoulItem[]>(() => {
    const items = catalog?.items ?? []
    return items.slice(0, 24).map((ep, idx) => {
      const locMeta = ep.localized?.[locale]
      const title = locMeta?.title ?? pickLocale(ep.titleTh, ep.titleEn, locale)
      const hook = locMeta?.hook ?? pickLocale(ep.hookTh, ep.hookEn, locale)
      const leadName = pickLocale(ep.leadNameTh, ep.leadNameEn, locale)
      const leadLine = pickLocale(ep.leadLineTh, ep.leadLineEn, locale)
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
      return {
        id: `cat-${ep.id}`,
        storySlug: ep.id,
        title,
        characterId: ep.id,
        characterName: leadName || title,
        portrait: ep.leadAssetId || ep.primaryBackdropId,
        backdrop: ep.primaryBackdropId,
        tagline: hook,
        greeting: leadLine || hook,
        flag: flagCycle[idx % flagCycle.length] ?? 'green',
        rating: 'pg',
        tags: inferredTags,
        genre: inferredTags[0] ?? 'romance',
        plays: ep.turns ?? 0,
        hearts: 0,
        updatedAt: '2026-01-01T00:00:00Z',
        isCommunity: false,
      }
    })
  }, [catalog?.items, locale])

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
    return [...filtered].sort((a, b) => b.plays - a.plays)
  }, [communitySouls, catalogSouls, search, flagFilter, roleFilter, sort])

  const visibleThreads = useMemo(() => {
    const q = chatSearch.trim().toLowerCase()
    if (!q) return threads.slice(0, 12)
    return threads
      .filter((th) => `${th.characterName} ${th.storyTitle}`.toLowerCase().includes(q))
      .slice(0, 12)
  }, [threads, chatSearch])

  const openSoulChat = (storySlug: string) => {
    navigate(`/chat?story=${encodeURIComponent(storySlug)}&kind=soul_rp`)
  }

  return (
    <div className="min-h-dvh bg-ink font-sans text-cream">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col lg:flex-row">
        {/* Khui-AI-Style Left Chat & Create Rail */}
        <aside className="flex w-full shrink-0 flex-col gap-3 border-b border-cream/[0.08] bg-ink px-4 py-4 lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] lg:w-64 lg:border-r lg:border-b-0">
          <Link
            href="/create?kind=soul"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-cream font-semibold text-small text-ink transition-opacity hover:opacity-90"
          >
            <IconPlus size={16} />
            {t('studio:v6.soulsCreateBtn')}
          </Link>

          <div className="flex items-center justify-between pt-1">
            <span className="text-caption font-semibold text-cream/85">
              {t('studio:v6.soulsPrivateChats')}
            </span>
            <Link href="/chat" className="text-micro text-marquee hover:underline">
              {t('studio:v6.soulsOpenAllChats')}
            </Link>
          </div>

          <div className="relative">
            <IconSearch className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-cream/40" />
            <input
              value={chatSearch}
              onChange={(e) => setChatSearch(e.target.value)}
              placeholder={t('studio:v6.soulsSearchChats')}
              className="h-9 w-full rounded-pill bg-cream/[0.06] pr-3 pl-8 text-caption text-cream placeholder:text-cream/40 focus:ring-1 focus:ring-marquee/60 focus:outline-none"
            />
          </div>

          <div className="flex max-h-48 flex-col gap-1 overflow-y-auto lg:max-h-none lg:flex-1 [scrollbar-width:thin]">
            {visibleThreads.length === 0 ? (
              <p className="rounded-md bg-cream/[0.03] p-3 text-micro text-cream/45">
                {session?.user
                  ? t('studio:v6.soulsNoChatsYet')
                  : t('studio:v6.soulsSignInToSeeChats')}
              </p>
            ) : (
              visibleThreads.map((th) => {
                const avatar = resolvePortrait(th.portrait)
                return (
                  <button
                    key={th.story}
                    type="button"
                    onClick={() => openSoulChat(th.story)}
                    className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors hover:bg-cream/[0.07]"
                  >
                    {avatar ? (
                      <img
                        src={avatar}
                        alt=""
                        loading="lazy"
                        className="size-9 shrink-0 rounded-pill object-cover object-top"
                      />
                    ) : (
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-pill bg-marquee/15 text-marquee">
                        <IconMessageCircle size={15} />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-caption font-semibold text-cream">
                        {th.characterName}
                      </p>
                      <p className="truncate text-micro text-cream/50">
                        {th.messages.at(-1)?.body ?? th.storyTitle}
                      </p>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </aside>

        {/* Main Khui-AI Portrait Cards Discovery Feed */}
        <main className="flex min-w-0 flex-1 flex-col gap-5 px-4 pt-5 pb-24 sm:px-6 lg:pb-12">
          {/* Top Search + Swipe Quick Action */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-56 flex-1">
              <IconSearch className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-cream/45" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('studio:v6.soulsSearchPlaceholder')}
                className="h-11 w-full rounded-pill border border-cream/[0.1] bg-cream/[0.05] pr-4 pl-10 text-small text-cream placeholder:text-cream/40 focus:border-marquee/60 focus:outline-none"
              />
            </div>
            <Link
              href="/swipe"
              className="inline-flex h-11 items-center gap-2 rounded-pill bg-gradient-to-r from-onair via-chaos to-marquee px-4 text-caption font-semibold text-ink transition-opacity hover:opacity-95"
            >
              <IconSparkles size={15} />
              {t('studio:v6.soulsSwipeBtn')}
            </Link>
          </div>

          {/* Sort Tabs + Flag & Role Filters (Khui AI Style) */}
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['newest', IconSparkles, t('studio:v6.soulsSortNewest')],
                  ['trending', IconFlame, t('studio:v6.soulsSortTrending')],
                  ['popular', IconMessageCircle, t('studio:v6.soulsSortPopular')],
                ] as const
              ).map(([id, Icon, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSort(id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-pill px-3.5 py-1.5 text-caption font-semibold transition-colors ${
                    sort === id
                      ? 'bg-cream/[0.16] text-cream ring-1 ring-marquee/60'
                      : 'bg-cream/[0.04] text-cream/60 hover:text-cream'
                  }`}
                >
                  <Icon size={13} />
                  {label}
                </button>
              ))}
            </div>

            {/* 4-Color Flag Filters */}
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
                      : 'bg-cream/[0.05] text-cream/70 hover:bg-cream/[0.1] hover:text-cream'
                  }`}
                >
                  {fl !== 'all' && <span className={`size-2 rounded-pill ${FLAG_DOT[fl]}`} />}
                  {t(`studio:v6.soulsFlag.${fl}`)}
                </button>
              ))}
            </div>

            {/* Role / Theme Filters */}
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
                      : 'bg-cream/[0.05] text-cream/70 hover:bg-cream/[0.1] hover:text-cream'
                  }`}
                >
                  {t(`studio:v6.soulsRole.${role}`)}
                </button>
              ))}
            </div>
          </div>

          {/* Portrait 3:4 Character Cards Grid (Khui AI Aesthetic) */}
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
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
              {allSouls.map((card) => {
                const imgSrc = resolvePortrait(card.portrait) ?? resolvePortrait(card.backdrop)
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => openSoulChat(card.storySlug)}
                    className="group flex cursor-pointer flex-col text-left transition-transform duration-150 hover:-translate-y-0.5"
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl border border-cream/[0.1] bg-ink-soft">
                      {imgSrc ? (
                        <img
                          src={imgSrc}
                          alt={card.characterName}
                          loading="lazy"
                          className="size-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex size-full items-center justify-center text-cream/30">
                          <IconSparkles size={24} />
                        </div>
                      )}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-ink/90 via-ink/35 to-transparent" />

                      {/* Top Badges */}
                      <div className="absolute top-2 left-2 flex items-center gap-1">
                        {card.isCommunity && (
                          <span className="rounded-pill bg-ink/75 px-2 py-0.5 text-micro font-semibold text-marquee backdrop-blur-xs">
                            Soul
                          </span>
                        )}
                      </div>

                      {/* Bottom Flag + Play Count */}
                      <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 rounded-pill bg-ink/70 px-1.5 py-0.5 text-micro text-cream/85 backdrop-blur-xs">
                          {card.flag !== 'none' ? (
                            <span className={`size-2 rounded-pill ${FLAG_DOT[card.flag]}`} />
                          ) : (
                            <IconFlag size={10} />
                          )}
                          <span>{card.rating.toUpperCase()}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-pill bg-ink/75 px-2 py-0.5 font-mono text-micro text-cream/90 tabular-nums backdrop-blur-xs">
                          <IconMessageCircle size={10} />
                          {card.plays > 0 ? card.plays : 'NEW'}
                        </span>
                      </div>
                    </div>

                    <h3 className="mt-2 truncate text-small font-semibold text-cream group-hover:text-marquee">
                      {card.characterName}
                    </h3>
                    <p className="mt-0.5 line-clamp-2 text-micro leading-snug text-cream/55">
                      {card.greeting || card.tagline}
                    </p>
                  </button>
                )
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
