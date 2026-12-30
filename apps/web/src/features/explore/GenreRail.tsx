import { assetUrl, hasAsset } from '@ep/assets'
import { type CatalogListResponse, type CharacterThread, UNCHAINED_SEASON_ID } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { useSession } from '../../lib/auth-client.ts'
import { ActorAvatar } from '../../stage/renderers/ActorAvatar.tsx'
import { Bone } from '../../ui/Bones.tsx'
import {
  IconChat,
  IconChevron,
  IconCoin,
  IconCompass,
  IconDocs,
  IconFilm,
  IconFolder,
  IconFriends,
  IconHome,
  IconSpark,
  IconSwipe,
  IconTrophy,
} from '../../ui/ExploreIcons.tsx'
import { useCoinWallet } from '../../voice/useCoinWallet.ts'
import { fetchInbox } from '../solo/extrasApi.ts'

export const FOR_YOU = 'for-you'
export const WITH_FRIENDS = 'friends'
export const genrePath = (genre: string) =>
  genre === FOR_YOU ? '/episodes' : `/episodes?genre=${encodeURIComponent(genre)}`

interface Entry {
  id: string
  label: string
  picture: string
}

const INITIAL_GENRES = 5

/** Unified minimine-style navigation rail: Check-in card, Discover, Create CTA, Live Inbox Threads, Your Space, and Collapsible Genres. */
export function GenreRail({
  catalog,
  chosen,
  collapsed = false,
  onToggleCollapse,
}: {
  catalog: CatalogListResponse | null
  chosen: string
  collapsed?: boolean
  onToggleCollapse?: () => void
}) {
  const { t, i18n } = useTranslation()
  const isTh = i18n.language.startsWith('th')
  const locale = normalizeLocale(i18n.language)
  const { data: session } = useSession()
  const signedIn = Boolean(session?.user)
  const [showAllGenres, setShowAllGenres] = useState(false)
  const [threads, setThreads] = useState<CharacterThread[]>([])
  const [checkinToast, setCheckinToast] = useState<string | null>(null)

  const { wallet, claimDailyCheckin, isClaimingDaily } = useCoinWallet({
    enabled: signedIn,
    playerToken: null,
    apiBase: '',
    defaultCurrency: isTh ? 'thb' : 'usd',
  })

  useEffect(() => {
    if (!signedIn) {
      setThreads([])
      return
    }
    let active = true
    fetchInbox(locale)
      .then((res) => {
        if (!active || res === 'signedOut') return
        setThreads(res.threads.slice(0, 5))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [signedIn, locale])

  async function onCheckin() {
    if (!signedIn || isClaimingDaily) return
    await claimDailyCheckin()
    setCheckinToast(t('pages.explore.checkinClaimed'))
    setTimeout(() => setCheckinToast(null), 2600)
  }

  const pictureOf = (season: string) =>
    catalog?.items.find(({ seasonId, flagship }) => seasonId === season && flagship)
      ?.primaryBackdropId ?? ''

  const genreEntries: Entry[] = (catalog?.seasons ?? [])
    .filter(({ id }) => id !== UNCHAINED_SEASON_ID)
    .map(({ id, titleTh, titleEn }) => ({
      id,
      label: pickLocale(i18n.language, titleTh, titleEn),
      picture: pictureOf(id),
    }))

  const visibleGenres = showAllGenres ? genreEntries : genreEntries.slice(0, INITIAL_GENRES)

  return (
    <nav
      aria-label={t('pages.explore.genres')}
      className="sticky top-20 z-20 -mx-4 bg-ink/95 px-4 backdrop-blur-md sm:-mx-6 sm:px-6 lg:top-24 lg:m-0 lg:flex lg:max-h-[calc(100dvh-7rem)] lg:flex-col lg:gap-4 lg:self-start lg:overflow-y-auto lg:bg-transparent lg:p-0 lg:pr-1 lg:backdrop-blur-none [scrollbar-width:thin]"
    >
      {/* Mobile horizontal quick-pill bar */}
      <ul className="flex gap-2 overflow-x-auto py-2 [scrollbar-width:none] lg:hidden">
        <li className="shrink-0">
          <MobilePill href={genrePath(FOR_YOU)} active={chosen === FOR_YOU}>
            <IconHome size={15} />
            {t('pages.explore.forYou')}
          </MobilePill>
        </li>
        <li className="shrink-0">
          <MobilePill href={genrePath(UNCHAINED_SEASON_ID)} active={chosen === UNCHAINED_SEASON_ID}>
            <IconFilm size={15} />
            {t('pages.explore.unchainedShort')}
          </MobilePill>
        </li>
        <li className="shrink-0">
          <MobilePill href={genrePath(WITH_FRIENDS)} active={chosen === WITH_FRIENDS}>
            <IconFriends size={15} />
            {t('pages.explore.friends')}
          </MobilePill>
        </li>
        <li className="shrink-0">
          <MobilePill href="/inbox" active={false}>
            <IconChat size={15} />
            {t('pages.explore.chatShort')}
          </MobilePill>
        </li>
        {genreEntries.map((entry) => (
          <li key={entry.id} className="shrink-0">
            <RailLink entry={entry} isChosen={entry.id === chosen} />
          </li>
        ))}
      </ul>

      {/* Desktop Collapsible Sidebar (Full 4-group nav OR sleek 4.25rem Icon Rail) */}
      <div className="hidden lg:flex lg:flex-col lg:gap-4">
        {onToggleCollapse && (
          <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-end'}`}>
            <button
              type="button"
              onClick={onToggleCollapse}
              title={t(collapsed ? 'pages.explore.expandSidebar' : 'pages.explore.collapseSidebar')}
              aria-label={t(
                collapsed ? 'pages.explore.expandSidebar' : 'pages.explore.collapseSidebar',
              )}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-pill border border-cream/15 bg-ink-soft/75 px-2.5 font-display text-micro font-bold text-cream-dim transition-colors hover:border-marquee hover:text-cream"
            >
              <IconChevron
                size={14}
                className={`transition-transform ${collapsed ? '-rotate-90' : 'rotate-90'}`}
              />
              {!collapsed && <span>{t('pages.explore.collapseSidebar')}</span>}
            </button>
          </div>
        )}

        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <IconRailLink
              href={genrePath(FOR_YOU)}
              active={chosen === FOR_YOU}
              label={t('pages.explore.forYou')}
            >
              <IconHome size={19} />
            </IconRailLink>
            <IconRailLink
              href={genrePath(UNCHAINED_SEASON_ID)}
              active={chosen === UNCHAINED_SEASON_ID}
              label={t('pages.explore.unchainedShort')}
            >
              <IconFilm size={19} />
            </IconRailLink>
            <IconRailLink href="/swipe" active={false} label={t('pages.explore.swipe.open')}>
              <IconSwipe size={19} />
            </IconRailLink>
            <IconRailLink
              href={genrePath(WITH_FRIENDS)}
              active={chosen === WITH_FRIENDS}
              label={t('pages.explore.friends')}
            >
              <IconFriends size={19} />
            </IconRailLink>
            <IconRailLink href="/rooms" active={false} label={t('pages.explore.openRoomsQuick')}>
              <IconCompass size={19} />
            </IconRailLink>
            <Link
              href="/create"
              title={t('pages.explore.createWorld')}
              aria-label={t('pages.explore.createWorld')}
              className="my-1 flex size-11 items-center justify-center rounded-card border-2 border-marquee bg-marquee text-ink shadow-offset-onair transition-transform hover:-translate-y-0.5"
            >
              <IconSpark size={18} />
            </Link>
            <IconRailLink href="/inbox" active={false} label={t('pages.explore.yourChats')}>
              <IconChat size={19} />
            </IconRailLink>
            <IconRailLink href="/me" active={false} label={t('social.nav.myProfile')}>
              <IconFriends size={18} />
            </IconRailLink>
            <IconRailLink href="/trophies" active={false} label={t('keepsake.nav', { ns: 'solo' })}>
              <IconTrophy size={18} />
            </IconRailLink>
            <IconRailLink
              href="/episodes/mine"
              active={false}
              label={t('mine.heading', { ns: 'create' })}
            >
              <IconFolder size={18} />
            </IconRailLink>
            <IconRailLink href="/docs" active={false} label={t('pages.explore.docsGuide')}>
              <IconDocs size={18} />
            </IconRailLink>
          </div>
        ) : (
          <>
            {/* 1. Daily Check-in Mini-Card (collapses to a sleek 1-line streak pill after claiming) */}
            {signedIn && wallet ? (
              wallet.canClaimDaily || checkinToast ? (
                <button
                  type="button"
                  disabled={!wallet.canClaimDaily || isClaimingDaily}
                  onClick={() => void onCheckin()}
                  className="group flex cursor-pointer flex-col gap-1 rounded-card border-2 border-marquee/70 bg-ink-soft px-3.5 py-3 text-left transition-colors hover:border-marquee focus-visible:outline-3 focus-visible:outline-cream"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-display text-caption font-black text-marquee">
                      <IconCoin size={14} />
                      {t('pages.explore.checkinTitle')}
                    </span>
                    <span className="font-mono text-caption font-bold text-cream tabular-nums">
                      {wallet.totalBalance}
                    </span>
                  </div>
                  <p className="font-display text-label font-bold text-cream">
                    {checkinToast ?? t('pages.explore.checkinClaim')}
                  </p>
                  <p className="text-caption text-cream-dim">
                    {t('pages.explore.checkinStreakHint')}
                  </p>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 rounded-pill border border-cream/15 bg-ink-soft/60 px-3 py-2 text-caption">
                  <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-display font-bold text-saved">
                    <IconCoin size={13} className="shrink-0" />
                    <span className="truncate">
                      {t('pages.explore.checkinDone', { count: wallet.checkinStreak })}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono font-bold text-cream tabular-nums">
                    {wallet.totalBalance}
                  </span>
                </div>
              )
            ) : (
              <Link
                href="/inbox"
                className="flex flex-col gap-1 rounded-card border-2 border-cream/15 bg-ink-soft/70 px-3.5 py-3 transition-colors hover:border-marquee focus-visible:outline-3 focus-visible:outline-cream"
              >
                <span className="inline-flex items-center gap-1.5 font-display text-caption font-black text-marquee">
                  <IconCoin size={14} />
                  {t('pages.explore.welcomeTitle')}
                </span>
                <span className="font-display text-label font-bold text-cream">
                  {t('pages.explore.welcomeClaim')}
                </span>
              </Link>
            )}

            {/* 2. Discover Primary Navigation */}
            <ul className="flex flex-col gap-1">
              <li>
                <NavRow href={genrePath(FOR_YOU)} active={chosen === FOR_YOU}>
                  <IconHome size={17} />
                  {t('pages.explore.forYou')}
                </NavRow>
              </li>
              <li>
                <NavRow
                  href={genrePath(UNCHAINED_SEASON_ID)}
                  active={chosen === UNCHAINED_SEASON_ID}
                >
                  <IconFilm size={17} />
                  {t('pages.explore.unchainedShort')}
                </NavRow>
              </li>
              <li>
                <NavRow href="/swipe" active={false}>
                  <IconSwipe size={17} />
                  {t('pages.explore.swipe.open')}
                </NavRow>
              </li>
              <li>
                <NavRow href={genrePath(WITH_FRIENDS)} active={chosen === WITH_FRIENDS}>
                  <IconFriends size={17} />
                  {t('pages.explore.friends')}
                </NavRow>
              </li>
              <li>
                <NavRow href="/rooms" active={false}>
                  <IconCompass size={17} />
                  {t('pages.explore.openRoomsQuick')}
                </NavRow>
              </li>
            </ul>

            {/* Prominent Create CTA */}
            <Link
              href="/create"
              className="flex min-h-11 items-center justify-center gap-2 rounded-card border-2 border-marquee bg-marquee px-3.5 py-2.5 font-display text-label font-black text-ink shadow-offset-onair transition-transform hover:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-cream"
            >
              <IconSpark size={16} />
              {t('pages.explore.createWorld')}
            </Link>

            {/* 3. Live Active Character Chats */}
            <div className="flex flex-col gap-2 border-t border-cream/10 pt-3">
              <div className="flex items-center justify-between px-2">
                <span className="font-display text-caption font-bold text-cream-dim">
                  {t('pages.explore.yourChats')}
                </span>
                <Link
                  href="/inbox"
                  className="text-caption font-bold text-marquee hover:underline focus-visible:outline-2 focus-visible:outline-cream"
                >
                  {threads.length > 0
                    ? t('pages.explore.allCount', { count: threads.length })
                    : t('pages.explore.openChat')}
                </Link>
              </div>
              {threads.length > 0 ? (
                <ul className="flex flex-col gap-1">
                  {threads.map((thread) => {
                    const latest = thread.messages.at(-1)?.body ?? thread.storyTitle
                    return (
                      <li key={thread.story}>
                        <Link
                          href={`/inbox?story=${encodeURIComponent(thread.story)}`}
                          className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-ink-soft focus-visible:outline-2 focus-visible:outline-cream"
                        >
                          <span className="relative size-8 shrink-0 overflow-hidden rounded-pill border border-cream/20 bg-ink-soft">
                            <ActorAvatar
                              visual={thread.visual}
                              portrait={thread.portrait}
                              alt={thread.characterName}
                              className="size-full object-cover object-top"
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-display text-caption font-bold text-cream">
                              {thread.characterName}
                            </span>
                            <span className="block truncate text-caption text-cream-dim">
                              {latest}
                            </span>
                          </span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <Link
                  href="/inbox"
                  className="flex items-center gap-2 rounded-lg border border-dashed border-cream/15 px-3 py-2 text-caption text-cream-dim transition-colors hover:border-marquee hover:text-cream"
                >
                  <IconChat size={15} />
                  {t('pages.explore.pickCharacterChat')}
                </Link>
              )}
            </div>

            {/* 4. Your Space + Collapsible Genres */}
            <div className="flex flex-col gap-1 border-t border-cream/10 pt-3">
              <NavRow href="/me" active={false}>
                <IconFriends size={16} />
                {t('social.nav.myProfile')}
              </NavRow>
              <NavRow href="/trophies" active={false}>
                <IconTrophy size={16} />
                {t('keepsake.nav', { ns: 'solo' })}
              </NavRow>
              <NavRow href="/episodes/mine" active={false}>
                <IconFolder size={16} />
                {t('mine.heading', { ns: 'create' })}
              </NavRow>
              <NavRow href="/docs" active={false}>
                <IconDocs size={16} />
                {t('pages.explore.docsGuide')}
              </NavRow>
            </div>

            <div className="flex flex-col gap-1 border-t border-cream/10 pt-3">
              <span className="px-2 pb-1 font-display text-caption font-bold text-cream-dim">
                {t('pages.explore.genres')}
              </span>
              <ul className="flex flex-col gap-1">
                {visibleGenres.map((entry) => (
                  <li key={entry.id}>
                    <RailLink entry={entry} isChosen={entry.id === chosen} />
                  </li>
                ))}
                {!catalog &&
                  [0, 1, 2, 3, 4].map((index) => (
                    <li key={index}>
                      <Bone className="h-10 w-full rounded-pill" />
                    </li>
                  ))}
              </ul>
              {genreEntries.length > INITIAL_GENRES && (
                <button
                  type="button"
                  onClick={() => setShowAllGenres((v) => !v)}
                  className="mt-1 flex items-center gap-1.5 rounded-pill px-2.5 py-1.5 text-caption font-bold text-cream-dim hover:bg-ink-soft hover:text-cream"
                >
                  <IconChevron
                    size={14}
                    direction="down"
                    className={`transition-transform ${showAllGenres ? 'rotate-180' : ''}`}
                  />
                  {showAllGenres
                    ? t('pages.explore.showLessGenres')
                    : t('pages.explore.showMoreGenres', {
                        count: genreEntries.length - INITIAL_GENRES,
                      })}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </nav>
  )
}

function IconRailLink({
  href,
  active,
  label,
  children,
}: {
  href: string
  active: boolean
  label: string
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      title={label}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={`flex size-11 items-center justify-center rounded-xl transition-colors focus-visible:outline-3 focus-visible:outline-cream ${
        active ? 'bg-marquee text-ink' : 'text-cream-dim hover:bg-ink-soft hover:text-cream'
      }`}
    >
      {children}
    </Link>
  )
}

function MobilePill({
  href,
  active,
  children,
}: {
  href: string
  active: boolean
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`flex min-h-10 items-center gap-1.5 rounded-pill px-3.5 font-display text-caption font-bold whitespace-nowrap transition-colors ${
        active ? 'bg-marquee text-ink' : 'bg-ink-soft text-cream-dim hover:text-cream'
      }`}
    >
      {children}
    </Link>
  )
}

function NavRow({
  href,
  active,
  children,
}: {
  href: string
  active: boolean
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`flex min-h-10 items-center gap-2.5 rounded-lg px-3 font-display text-label font-bold transition-colors focus-visible:outline-3 focus-visible:outline-cream ${
        active ? 'bg-marquee text-ink' : 'text-cream-dim hover:bg-ink-soft hover:text-cream'
      }`}
    >
      {children}
    </Link>
  )
}

function RailLink({
  entry: { id, label, picture },
  isChosen,
}: {
  entry: Entry
  isChosen: boolean
}) {
  const link = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    if (isChosen) link.current?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [isChosen])
  return (
    <Link
      ref={link}
      href={genrePath(id)}
      aria-current={isChosen ? 'page' : undefined}
      className={`flex min-h-10 items-center gap-2.5 rounded-pill py-1 pr-3 pl-1.5 font-display text-caption font-bold whitespace-nowrap transition-colors focus-visible:outline-3 focus-visible:outline-cream lg:whitespace-normal ${isChosen ? 'bg-marquee text-ink' : 'text-cream-dim hover:bg-ink-soft hover:text-cream max-lg:bg-ink-soft'}`}
    >
      {hasAsset(picture) && (
        <img
          src={assetUrl(picture, 128)}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-7 shrink-0 rounded-pill border-2 border-ink object-cover"
        />
      )}
      {label}
    </Link>
  )
}
