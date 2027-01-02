import { assetUrl, hasAsset } from '@ep/assets'
import type { StoryCard } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'wouter'
import { fetchMyStories } from '../features/create/madeStories.ts'
import { loginPath } from '../features/entry/returnPath.ts'
import { useSession } from '../lib/auth-client.ts'
import { Button, buttonClass, Card, Pill, StageFrame } from '../ui/index.ts'

interface EventItem {
  id: string
  slug: string
  i18n: Record<string, { title?: string; subtitle?: string }>
  bannerUrl: string | null
  startsAt: string
  endsAt: string
  rules: {
    minNodes?: number
    minCast?: number
    minEndings?: number
    requiredTag?: string
    minTurnsPerStory?: number
    minUniquePlayers?: number
    minTurnsPerPlayer?: number
  }
  maxStoriesPerUser: number
  rewardCoins: number
  continuityMultiplier: number
}

interface EventEntry {
  story_id: string
  status: string
  verified_turns: number
  verified_unique_players: number
}

export function EventsPage() {
  const { t, i18n } = useTranslation()
  const { slug } = useParams<{ slug?: string }>()
  const { data: session } = useSession()
  const [, navigate] = useLocation()
  const isTh = i18n.language.startsWith('th')
  const langKey = isTh
    ? 'th'
    : i18n.language.startsWith('ko')
      ? 'ko'
      : i18n.language.startsWith('ja')
        ? 'ja'
        : 'en'

  const [events, setEvents] = useState<EventItem[]>([])
  const [selected, setSelected] = useState<EventItem | null>(null)
  const [entries, setEntries] = useState<EventEntry[]>([])
  const [myStories, setMyStories] = useState<StoryCard[]>([])
  const [storyIdInput, setStoryIdInput] = useState('')
  const [joiningSlug, setJoiningSlug] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!session?.user) {
      setMyStories([])
      return
    }
    let alive = true
    void fetchMyStories().then((list) => {
      if (alive) setMyStories(list)
    })
    return () => {
      alive = false
    }
  }, [session?.user])

  useEffect(() => {
    setLoading(true)
    fetch('/api/events', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : { events: [] }))
      .then((d: { events: EventItem[] }) => {
        setEvents(d.events)
        const target = (slug ? d.events.find((e) => e.slug === slug) : d.events[0]) ?? null
        if (target) {
          setSelected(target)
          fetch(`/api/events/${encodeURIComponent(target.slug)}`, { credentials: 'include' })
            .then((r) => (r.ok ? r.json() : null))
            .then((detail: { myEntries?: EventEntry[] } | null) => {
              if (detail?.myEntries) setEntries(detail.myEntries)
            })
            .catch(() => undefined)
        }
      })
      .finally(() => setLoading(false))
  }, [slug])

  const joinEvent = async (explicitSlug?: string) => {
    if (!selected) return
    if (!session?.user) {
      navigate(loginPath(`/events/${selected.slug}`))
      return
    }
    const clean = (explicitSlug ?? storyIdInput).trim()
    if (!clean) return
    setMsg(null)
    setJoiningSlug(clean)
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(selected.slug)}/join`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storyId: clean }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        verifiedTurns?: number
        verifiedUniquePlayers?: number
      }
      if (!res.ok) {
        setMsg(
          json.error === 'MAX_ENTRIES_REACHED'
            ? t('growth.events.errMax', { max: selected.maxStoriesPerUser })
            : t('growth.events.errGeneric'),
        )
        return
      }
      setMsg(t('growth.events.joinedOk'))
      setStoryIdInput('')
      setEntries((prev) => [
        {
          story_id: clean,
          status: 'joined',
          verified_turns: json.verifiedTurns ?? 0,
          verified_unique_players: json.verifiedUniquePlayers ?? 0,
        },
        ...prev.filter((e) => e.story_id !== clean),
      ])
    } finally {
      setJoiningSlug(null)
    }
  }

  const activeText = selected?.i18n[langKey] ?? selected?.i18n.th ?? selected?.i18n.en

  return (
    <StageFrame wide>
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        {loading ? (
          <p className="py-12 text-center text-cream-dim">{t('growth.events.loading')}</p>
        ) : !selected ? (
          <Card variant="stage" className="p-8 text-center">
            <h1 className="font-display text-heading font-black text-cream">
              {t('growth.events.empty')}
            </h1>
            <Link href="/create" className={`${buttonClass('primary', 'md')} mt-4 inline-flex`}>
              {t('growth.events.createCta')}
            </Link>
          </Card>
        ) : (
          <>
            <section className="relative overflow-hidden rounded-card border-2 border-marquee/40 bg-ink">
              <img
                src={selected.bannerUrl ?? '/events-quest-banner.jpg'}
                alt=""
                className="h-64 w-full object-cover object-right sm:h-80"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/85 to-ink/30 sm:bg-gradient-to-r sm:from-ink sm:via-ink/82 sm:to-transparent" />
              <div className="absolute inset-0 flex max-w-xl flex-col justify-center gap-3 p-6 sm:p-8">
                <div className="flex flex-wrap gap-2">
                  <Pill tone="marquee">{t('growth.events.badge')}</Pill>
                  <Pill tone="saved">
                    {selected.startsAt.slice(0, 10)} → {selected.endsAt.slice(0, 10)}
                  </Pill>
                </div>
                <h1 className="font-display text-display font-bold tracking-tight text-balance text-cream">
                  {activeText?.title ?? selected.slug}
                </h1>
                <p className="text-body text-cream-dim">{activeText?.subtitle}</p>
              </div>
            </section>

            <section className="grid gap-4 md:grid-cols-3">
              <Card variant="stage" className="flex flex-col gap-2 p-5">
                <span className="font-display text-caption font-black text-marquee uppercase">
                  {t('growth.events.t1Kicker')}
                </span>
                <h2 className="font-display text-lead font-black text-cream">
                  {t('growth.events.t1Title')}
                </h2>
                <p className="text-small text-cream-dim">
                  {t('growth.events.t1Desc', {
                    nodes: selected.rules.minNodes ?? 8,
                    cast: selected.rules.minCast ?? 2,
                    endings: selected.rules.minEndings ?? 3,
                    tag: selected.rules.requiredTag ?? 'Only on EP',
                  })}
                </p>
              </Card>

              <Card variant="stage" className="flex flex-col gap-2 p-5">
                <span className="font-display text-caption font-black text-saved uppercase">
                  {t('growth.events.t2Kicker')}
                </span>
                <h2 className="font-display text-lead font-black text-cream">
                  {t('growth.events.t2Title', {
                    coins: selected.rewardCoins,
                    max:
                      selected.rewardCoins *
                      selected.maxStoriesPerUser *
                      selected.continuityMultiplier,
                  })}
                </h2>
                <p className="text-small text-cream-dim">
                  {t('growth.events.t2Desc', {
                    turns: selected.rules.minTurnsPerStory ?? 500,
                    players: selected.rules.minUniquePlayers ?? 30,
                    minPer: selected.rules.minTurnsPerPlayer ?? 3,
                    mult: selected.continuityMultiplier,
                  })}
                </p>
              </Card>

              <Card variant="stage" className="flex flex-col gap-2 p-5">
                <span className="font-display text-caption font-black text-drama uppercase">
                  {t('growth.events.t3Kicker')}
                </span>
                <h2 className="font-display text-lead font-black text-cream">
                  {t('growth.events.t3Title', { max: selected.maxStoriesPerUser })}
                </h2>
                <p className="text-small text-cream-dim">{t('growth.events.t3Desc')}</p>
              </Card>
            </section>

            <Card variant="stage" className="flex flex-col gap-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-heading font-black text-cream">
                  {t('growth.events.joinHeading')}
                </h2>
                <Link href="/create" className={buttonClass('cleanSecondary', 'sm')}>
                  {t('growth.events.newStory')}
                </Link>
              </div>

              {/* 1-Click Published Story Picker (no need to hunt for raw UUID slugs!) */}
              {session?.user && myStories.length > 0 && (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {myStories
                    .filter((st) => st.version !== null)
                    .map((st) => {
                      const alreadyJoined = entries.some((e) => e.story_id === st.slug)
                      const pic =
                        st.backdrop && hasAsset(st.backdrop)
                          ? assetUrl(st.backdrop, 512)
                          : st.backdrop?.startsWith('cas.')
                            ? `/api/assets/${st.backdrop}`
                            : undefined
                      return (
                        <div
                          key={st.id}
                          className="flex items-center gap-3 rounded-card border border-cream/12 bg-ink p-3"
                        >
                          <div className="size-12 shrink-0 overflow-hidden rounded-md bg-ink-soft">
                            {pic ? (
                              <img src={pic} alt="" className="size-full object-cover" />
                            ) : null}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-small font-semibold text-cream">
                              {st.title || st.slug}
                            </p>
                            <p className="truncate text-micro text-cream-dim">
                              v{st.version ?? 1} · {st.plays} {t('growth.events.turnsWord')}
                            </p>
                          </div>
                          <Button
                            variant={alreadyJoined ? 'secondary' : 'clean'}
                            size="sm"
                            disabled={alreadyJoined || joiningSlug === st.slug}
                            onClick={() => void joinEvent(st.slug)}
                          >
                            {alreadyJoined
                              ? t('growth.events.joinedOk')
                              : t('growth.events.joinBtn')}
                          </Button>
                        </div>
                      )
                    })}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <input
                  value={storyIdInput}
                  onChange={(e) => setStoryIdInput(e.target.value)}
                  placeholder={t('growth.events.slugPh')}
                  className="min-h-11 min-w-60 flex-1 rounded-pill border border-cream/20 bg-ink px-4 text-small text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
                />
                <Button variant="clean" size="md" onClick={() => void joinEvent()}>
                  {session?.user ? t('growth.events.joinBtn') : t('growth.events.signInJoin')}
                </Button>
              </div>
              {msg && <p className="font-display text-small font-bold text-marquee">{msg}</p>}

              {entries.length > 0 && (
                <ul className="flex flex-col gap-2 pt-2">
                  {entries.map((entry) => (
                    <li
                      key={entry.story_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-cream/10 bg-ink px-4 py-3 text-small"
                    >
                      <span className="font-mono font-bold text-cream">{entry.story_id}</span>
                      <span className="font-mono text-caption text-cream-dim tabular-nums">
                        {entry.verified_turns}/{selected.rules.minTurnsPerStory ?? 500}{' '}
                        {t('growth.events.turnsWord')} · {entry.verified_unique_players}/
                        {selected.rules.minUniquePlayers ?? 30} {t('growth.events.playersWord')}
                      </span>
                      <Pill tone="marquee">{entry.status}</Pill>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {events.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {events.map((ev) => (
                  <Link
                    key={ev.slug}
                    href={`/events/${ev.slug}`}
                    className={buttonClass(
                      ev.slug === selected.slug ? 'primary' : 'secondary',
                      'sm',
                    )}
                  >
                    {ev.i18n[langKey]?.title ?? ev.slug}
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </StageFrame>
  )
}
