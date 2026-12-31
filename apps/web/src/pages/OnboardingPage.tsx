import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import {
  LEGAL_CONFIG,
  PRONOUN_OPTIONS,
  type PronounOption,
  SOURCE_CHANNELS,
  type SourceChannel,
} from '@ep/contracts'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useSearchParams } from 'wouter'
import { useCatalog } from '../features/catalog/useCatalog.ts'
import { DobPicker } from '../features/onboarding/DobPicker.tsx'
import {
  readFirstTouchAttribution,
  setAnalyticsOptIn as saveAnalyticsOptIn,
} from '../lib/analytics.ts'
import { useSession } from '../lib/auth-client.ts'
import { Button } from '../ui/index.ts'

const PINNED_COUNTRIES = [
  { code: 'TH', label: 'Thailand', sub: 'TH', flag: '🇹🇭' },
  { code: 'GB', label: 'United Kingdom', sub: 'EN', flag: '🇬🇧' },
  { code: 'US', label: 'United States', sub: 'EN', flag: '🇺🇸' },
  { code: 'VN', label: 'Vietnam', sub: 'VI', flag: '🇻🇳' },
  { code: 'PH', label: 'Philippines', sub: 'PH', flag: '🇵🇭' },
] as const

const OTHER_COUNTRIES = [
  { code: 'KR', label: 'South Korea', sub: 'KO', flag: '🇰🇷' },
  { code: 'JP', label: 'Japan', sub: 'JA', flag: '🇯🇵' },
  { code: 'TW', label: 'Taiwan', sub: 'ZH-TW', flag: '🇹🇼' },
  { code: 'ID', label: 'Indonesia', sub: 'ID', flag: '🇮🇩' },
  { code: 'BR', label: 'Brazil', sub: 'PT-BR', flag: '🇧🇷' },
  { code: 'ES', label: 'Spain', sub: 'ES', flag: '🇪🇸' },
  { code: 'MX', label: 'Mexico', sub: 'ES', flag: '🇲🇽' },
  { code: 'DE', label: 'Germany', sub: 'DE', flag: '🇩🇪' },
  { code: 'FR', label: 'France', sub: 'FR', flag: '🇫🇷' },
  { code: 'SG', label: 'Singapore', sub: 'EN', flag: '🇸🇬' },
  { code: 'MY', label: 'Malaysia', sub: 'MS', flag: '🇲🇾' },
  { code: 'AU', label: 'Australia', sub: 'EN', flag: '🇦🇺' },
  { code: 'CA', label: 'Canada', sub: 'EN', flag: '🇨🇦' },
] as const

const STYLE_CHOICES = [
  { id: 'manhwa', asset: 'poster.astra-academy-cover' },
  { id: 'romance', asset: 'poster.saga-02-velvet-contract-cover' },
  { id: 'campus', asset: 'poster.saga-03-rain-bus-stop-cover' },
  { id: 'dark', asset: 'poster.saga-04-crimson-masquerade-cover' },
] as const

const GENRE_IDS = [
  'fantasy',
  'ceo',
  'firstlove',
  'gothic',
  'isekai',
  'comedy',
  'mystery',
  'cyber',
] as const

const CHAR_TYPE_IDS = ['tsundere', 'cold_ceo', 'teasing', 'warm', 'rival', 'loyal'] as const

const HOST_META: Record<
  'manhwa' | 'romance' | 'campus' | 'dark',
  { matchTag: string; portrait: string; blink?: string; glow: string }
> = {
  manhwa: {
    matchTag: '60-events',
    portrait: 'cast.astra.selena.neutral',
    blink: 'cast.astra.selena.blink',
    glow: 'from-marquee/20 via-logic/10 to-ink',
  },
  romance: {
    matchTag: 'ceo',
    portrait: 'cast.saga02.kirin.neutral',
    glow: 'from-drama/20 via-marquee/10 to-ink',
  },
  campus: {
    matchTag: 'campus',
    portrait: 'cast.saga03.mesa.neutral',
    glow: 'from-logic/25 via-saved/10 to-ink',
  },
  dark: {
    matchTag: 'vampire',
    portrait: 'cast.saga04.calix.neutral',
    glow: 'from-onair/25 via-drama/15 to-ink',
  },
}

const SPARKLES = [
  { id: 's1', x: -72, y: -54, d: 0 },
  { id: 's2', x: 74, y: -48, d: 0.06 },
  { id: 's3', x: -90, y: 12, d: 0.1 },
  { id: 's4', x: 88, y: 18, d: 0.14 },
  { id: 's5', x: -45, y: 66, d: 0.08 },
  { id: 's6', x: 48, y: 62, d: 0.12 },
  { id: 's7', x: 0, y: -76, d: 0.04 },
  { id: 's8', x: -24, y: -64, d: 0.16 },
]

function playMicroSfx(
  ctxRef: React.MutableRefObject<AudioContext | null>,
  enabled: boolean,
  kind: 'tick' | 'ratchet' | 'pop' | 'reward',
) {
  if (!enabled || typeof window === 'undefined') return
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    if (!ctxRef.current) ctxRef.current = new AudioCtx()
    const ctx = ctxRef.current
    if (ctx.state === 'suspended') void ctx.resume()
    const now = ctx.currentTime

    const playTone = (freq: number, delay: number, dur: number, vol: number) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, now + delay)
      gain.gain.setValueAtTime(0.0001, now + delay)
      gain.gain.linearRampToValueAtTime(vol, now + delay + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + delay)
      osc.stop(now + delay + dur + 0.02)
    }

    if (kind === 'tick') playTone(520, 0, 0.055, 0.05)
    else if (kind === 'ratchet') playTone(360, 0, 0.032, 0.035)
    else if (kind === 'pop') playTone(660, 0, 0.09, 0.045)
    else {
      playTone(523.25, 0, 0.18, 0.07)
      playTone(659.25, 0.08, 0.22, 0.07)
      playTone(783.99, 0.16, 0.34, 0.08)
    }
  } catch {
    // ignore audio restrictions
  }
}

export function OnboardingPage() {
  const { t, i18n } = useTranslation()
  const { data: session } = useSession()
  const { catalog } = useCatalog()
  const [, navigate] = useLocation()
  const [params] = useSearchParams()
  const isTh = i18n.language.startsWith('th')

  const nextPath = params.get('next') ?? ''
  const isFastTrack =
    nextPath.startsWith('/stories/') || nextPath.startsWith('/j/') || nextPath.startsWith('/room/')
  const isReconsent = params.get('reconsent') === '1'

  const [step, setStep] = useState(1)
  const [dir, setDir] = useState(1)
  const [sfxOn, setSfxOn] = useState(false)
  const audioRef = useRef<AudioContext | null>(null)
  const [minAge, setMinAge] = useState<number>(LEGAL_CONFIG.defaultMinAge)
  const [submitting, setSubmitting] = useState(false)
  const [errMsg, setErrMsg] = useState<string | null>(null)

  const [acceptTerms, setAcceptTerms] = useState(false)
  const [acceptPrivacy, setAcceptPrivacy] = useState(false)
  const [confirmAge, setConfirmAge] = useState(false)
  const [marketingOptIn, setMarketingOptIn] = useState(false)
  const [analyticsOptIn, setAnalyticsOptIn] = useState(false)

  const [countrySearch, setCountrySearch] = useState('')
  const [country, setCountry] = useState('TH')

  const [visualStyles, setVisualStyles] = useState<string[]>(['manhwa'])
  const [preferredGenres, setPreferredGenres] = useState<string[]>([])
  const [characterTypes, setCharacterTypes] = useState<string[]>([])

  const [nickname, setNickname] = useState(
    () => session?.user?.name?.split(' ')[0]?.slice(0, 24) ?? '',
  )
  const [pronoun, setPronoun] = useState<PronounOption>('you')
  const [born, setBorn] = useState('2000-01-01')

  const [sourceChannel, setSourceChannel] = useState<SourceChannel | null>(null)
  const [isTyping, setIsTyping] = useState(false)
  const [typedLen, setTypedLen] = useState(999)
  const [isBlinking, setIsBlinking] = useState(false)
  const [coinCount, setCoinCount] = useState(0)

  const sfx = useCallback(
    (kind: 'tick' | 'ratchet' | 'pop' | 'reward') => playMicroSfx(audioRef, sfxOn, kind),
    [sfxOn],
  )

  useEffect(() => {
    if (!session?.user) return
    fetch('/api/onboarding/state', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { minAge?: number; country?: string | null; nickname?: string | null } | null) => {
        if (!d) return
        if (d.minAge) setMinAge(d.minAge)
        if (d.country) setCountry(d.country)
        if (d.nickname && !nickname) setNickname(d.nickname)
      })
      .catch(() => undefined)
  }, [session?.user, nickname])

  const hostKey = (visualStyles[0] ?? 'manhwa') as keyof typeof HOST_META
  const host = HOST_META[hostKey] ?? HOST_META.manhwa
  const hostName = t(`growth.onb.hosts.${hostKey}.name`)
  const hostLine = t(`growth.onb.hosts.${hostKey}.line`, {
    nick: nickname.trim() || t('growth.onb.defaultNick'),
    pro: t(`growth.onb.pronouns.${pronoun}`),
  })

  useEffect(() => {
    if (step !== 4) return
    setIsTyping(true)
    setTypedLen(0)
    const t1 = window.setTimeout(() => {
      setIsTyping(false)
      sfx('pop')
      let i = 0
      const timer = window.setInterval(() => {
        i += 2
        setTypedLen(i)
        if (i >= hostLine.length) window.clearInterval(timer)
      }, 22)
      return () => window.clearInterval(timer)
    }, 260)
    return () => window.clearTimeout(t1)
  }, [step, hostLine, sfx])

  useEffect(() => {
    if (!host.blink || step < 4) return
    let active = true
    let timer = 0
    const schedule = () => {
      timer = window.setTimeout(
        () => {
          if (!active) return
          setIsBlinking(true)
          window.setTimeout(() => {
            if (active) setIsBlinking(false)
            schedule()
          }, 140)
        },
        3400 + Math.random() * 2200,
      )
    }
    schedule()
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [host.blink, step])

  useEffect(() => {
    if (step !== 7) return
    setCoinCount(0)
    sfx('reward')
    navigator.vibrate?.([12, 30, 18])
    const start = performance.now()
    const target = LEGAL_CONFIG.welcomeBonusCoins
    let raf = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 700)
      const eased = 1 - (1 - p) ** 3
      setCoinCount(Math.round(target * eased))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [step, sfx])

  const filteredCountries = useMemo(() => {
    const all = [...PINNED_COUNTRIES, ...OTHER_COUNTRIES]
    const q = countrySearch.trim().toLowerCase()
    if (!q) return all
    return all.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.sub.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q),
    )
  }, [countrySearch])

  const goTo = (target: number) => {
    setDir(target >= step ? 1 : -1)
    setStep(target)
    setErrMsg(null)
  }

  const submitConsent = async () => {
    if (!acceptTerms || !acceptPrivacy || !confirmAge || submitting) return
    setSubmitting(true)
    setErrMsg(null)
    try {
      const res = await fetch('/api/onboarding/consent', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acceptTerms: true,
          acceptPrivacy: true,
          confirmAge: true,
          marketingOptIn,
          analyticsOptIn,
          docVersion: LEGAL_CONFIG.docVersion,
          locale: i18n.language || 'th',
          attribution: readFirstTouchAttribution() ?? undefined,
        }),
      })
      if (!res.ok) throw new Error('consent_failed')
      saveAnalyticsOptIn(analyticsOptIn)
      sfx('tick')
      if (isFastTrack || isReconsent) {
        navigate(nextPath || '/episodes', { replace: true })
        return
      }
      goTo(2)
    } catch {
      setErrMsg(t('growth.onb.s1Err'))
    } finally {
      setSubmitting(false)
    }
  }

  const submitCountry = async () => {
    if (!country || submitting) return
    setSubmitting(true)
    try {
      const res = await fetch('/api/onboarding/country', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ country }),
      })
      if (res.ok) {
        const json = (await res.json()) as { minAge?: number }
        if (json.minAge) setMinAge(json.minAge)
      }
      sfx('tick')
      goTo(3)
    } finally {
      setSubmitting(false)
    }
  }

  const submitPreferences = async () => {
    if (submitting) return
    setSubmitting(true)
    try {
      await fetch('/api/onboarding/preferences', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visualStyles, preferredGenres, characterTypes }),
      })
      sfx('tick')
      goTo(4)
    } finally {
      setSubmitting(false)
    }
  }

  const submitPersona = async () => {
    if (!nickname.trim() || submitting) return
    setSubmitting(true)
    setErrMsg(null)
    try {
      const res = await fetch('/api/onboarding/persona', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: nickname.trim(), pronoun, born }),
      })
      if (res.status === 403) {
        setErrMsg(t('growth.onb.s4AgeErr', { min: minAge }))
        return
      }
      if (!res.ok) throw new Error('persona_failed')
      sfx('tick')
      goTo(5)
    } catch {
      setErrMsg(t('growth.onb.s4SaveErr'))
    } finally {
      setSubmitting(false)
    }
  }

  const submitSource = async (channel?: SourceChannel) => {
    const picked = channel ?? sourceChannel
    if (picked) {
      await fetch('/api/onboarding/source', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: picked }),
      }).catch(() => undefined)
      sfx('tick')
    }
    goTo(7)
  }

  const finishWelcome = async (toHostStory: boolean) => {
    await fetch('/api/onboarding/complete-welcome', {
      method: 'POST',
      credentials: 'include',
    }).catch(() => undefined)
    const matched = catalog?.items.find((it) => it.tags?.includes(host.matchTag))
    const fallback = catalog?.items.find((it) => Boolean(it.coverTypography))
    const targetId = matched?.id ?? fallback?.id
    navigate(toHostStory && targetId ? `/stories/${targetId}` : '/episodes', { replace: true })
  }

  const toggleArr = (arr: string[], id: string, max: number) =>
    arr.includes(id) ? arr.filter((x) => x !== id) : arr.length < max ? [...arr, id] : arr

  const totalSteps = isFastTrack || isReconsent ? 1 : 7
  const consentReady = acceptTerms && acceptPrivacy && confirmAge
  const randomNames = t('growth.onb.randomNames', { returnObjects: true }) as string[]

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`relative flex min-h-dvh flex-col overflow-hidden bg-gradient-to-b ${host.glow} bg-ink text-cream`}
      >
        <header className="relative z-20 mx-auto flex w-full max-w-2xl items-center gap-3 px-4 pt-5 pb-3">
          {step > 1 && step < 7 && (
            <button
              type="button"
              onClick={() => goTo(step - 1)}
              aria-label={t('growth.onb.back')}
              className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-pill border border-cream/20 bg-ink-soft text-cream hover:border-marquee"
            >
              ←
            </button>
          )}
          <div className="h-2 flex-1 overflow-hidden rounded-pill bg-cream/10">
            <motion.div
              className="h-full origin-left rounded-pill bg-gradient-to-r from-marquee to-drama"
              animate={{ scaleX: step / totalSteps }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            />
          </div>
          <span className="font-mono text-micro text-cream-dim tabular-nums">
            {step}/{totalSteps}
          </span>
          <button
            type="button"
            onClick={() => setSfxOn((v) => !v)}
            aria-label={t('growth.onb.toggleSfx')}
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-pill border border-cream/20 bg-ink-soft text-small hover:border-marquee"
          >
            {sfxOn ? '🔊' : '🔇'}
          </button>
        </header>

        <main className="relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 pb-24">
          <AnimatePresence mode="wait" custom={dir}>
            {step === 1 && (
              <motion.section
                key="s1"
                initial={{ opacity: 0, x: dir * 32 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: dir * -32 }}
                transition={{ duration: 0.2 }}
                className="flex flex-col gap-5"
              >
                <div className="text-center">
                  <h1 className="font-display text-heading font-black text-cream italic sm:text-display">
                    {t('growth.onb.s1Title')}
                  </h1>
                  <p className="mt-1 text-small text-cream-dim">{t('growth.onb.s1Sub')}</p>
                </div>

                <div className="flex flex-col gap-2.5">
                  {[
                    {
                      id: 'c-terms',
                      checked: acceptTerms,
                      set: setAcceptTerms,
                      req: true,
                      label: t('growth.onb.s1Terms'),
                      href: '/terms',
                    },
                    {
                      id: 'c-privacy',
                      checked: acceptPrivacy,
                      set: setAcceptPrivacy,
                      req: true,
                      label: t('growth.onb.s1Privacy'),
                      href: '/privacy',
                    },
                    {
                      id: 'c-age',
                      checked: confirmAge,
                      set: setConfirmAge,
                      req: true,
                      label: t('growth.onb.s1Age', { min: minAge }),
                    },
                    {
                      id: 'c-mkt',
                      checked: marketingOptIn,
                      set: setMarketingOptIn,
                      req: false,
                      label: t('growth.onb.s1Mkt'),
                    },
                    {
                      id: 'c-ana',
                      checked: analyticsOptIn,
                      set: setAnalyticsOptIn,
                      req: false,
                      label: t('growth.onb.s1Ana'),
                    },
                  ].map((item) => (
                    <motion.div
                      key={item.id}
                      whileTap={{ scale: 0.985 }}
                      className={`flex items-center justify-between gap-3 rounded-2xl border-2 p-3.5 transition-colors ${
                        item.checked
                          ? 'border-marquee bg-marquee/10'
                          : 'border-cream/15 bg-ink-soft/90 hover:border-cream/35'
                      }`}
                    >
                      <label
                        htmlFor={item.id}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                      >
                        <input
                          id={item.id}
                          type="checkbox"
                          checked={item.checked}
                          onChange={(e) => {
                            item.set(e.target.checked)
                            sfx('tick')
                          }}
                          className="sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={`flex size-6 shrink-0 items-center justify-center rounded-lg border-2 ${
                            item.checked
                              ? 'border-marquee bg-marquee text-ink'
                              : 'border-cream/30 bg-ink'
                          }`}
                        >
                          {item.checked && (
                            <motion.svg
                              viewBox="0 0 16 16"
                              className="size-4"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={2.5}
                            >
                              <motion.path
                                d="M3.5 8.5l3 3 6-6.5"
                                initial={{ pathLength: 0 }}
                                animate={{ pathLength: 1 }}
                                transition={{ duration: 0.18 }}
                              />
                            </motion.svg>
                          )}
                        </span>
                        <span className="font-display text-small font-bold text-cream">
                          <span
                            className={`mr-1.5 font-mono text-micro ${item.req ? 'text-marquee' : 'text-cream-dim'}`}
                          >
                            [{t(item.req ? 'growth.onb.req' : 'growth.onb.opt')}]
                          </span>
                          {item.label}
                        </span>
                      </label>
                      {item.href && (
                        <a
                          href={item.href}
                          target="_blank"
                          rel="noreferrer"
                          className="shrink-0 font-display text-caption font-bold text-cream-dim underline hover:text-marquee"
                        >
                          {t('growth.onb.read')}
                        </a>
                      )}
                    </motion.div>
                  ))}
                </div>

                {errMsg && (
                  <p className="text-center text-caption font-bold text-onair">{errMsg}</p>
                )}

                <Button
                  variant="primary"
                  size="lg"
                  disabled={!consentReady || submitting}
                  onClick={() => void submitConsent()}
                  className="w-full disabled:bg-cream/12 disabled:text-cream/70 disabled:opacity-100"
                >
                  {t('growth.onb.s1Cta')}
                </Button>
              </motion.section>
            )}

            {step === 2 && (
              <motion.section
                key="s2"
                initial={{ opacity: 0, x: dir * 32 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: dir * -32 }}
                transition={{ duration: 0.2 }}
                className="flex flex-col gap-4"
              >
                <div className="text-center">
                  <h1 className="font-display text-heading font-black text-cream italic">
                    {t('growth.onb.s2Title')}
                  </h1>
                  <p className="mt-1 text-small text-cream-dim">{t('growth.onb.s2Sub')}</p>
                </div>

                <input
                  type="search"
                  value={countrySearch}
                  onChange={(e) => setCountrySearch(e.target.value)}
                  placeholder={t('growth.onb.s2Search')}
                  className="min-h-11 rounded-pill border border-cream/20 bg-ink-soft px-4 text-small text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
                />

                <div className="flex max-h-80 flex-col gap-2 overflow-y-auto pr-1 [scrollbar-width:thin]">
                  {filteredCountries.map((c) => {
                    const active = country === c.code
                    return (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => {
                          setCountry(c.code)
                          sfx('tick')
                        }}
                        className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-colors ${
                          active
                            ? 'border-marquee bg-marquee/12 text-cream'
                            : 'border-cream/10 bg-ink-soft text-cream-dim hover:border-cream/35 hover:text-cream'
                        }`}
                      >
                        <span className="flex items-center gap-3 font-display text-small font-bold">
                          <span className="text-lead">{c.flag}</span>
                          {c.label}
                        </span>
                        <span className="flex items-center gap-2 text-caption">
                          {c.sub}
                          {active && (
                            <span className="flex size-5 items-center justify-center rounded-pill bg-marquee text-micro font-black text-ink">
                              ✓
                            </span>
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>

                <Button
                  variant="primary"
                  size="lg"
                  disabled={!country || submitting}
                  onClick={() => void submitCountry()}
                  className="w-full"
                >
                  {t('growth.onb.next')}
                </Button>
              </motion.section>
            )}

            {step === 3 && (
              <motion.section
                key="s3"
                initial={{ opacity: 0, x: dir * 32 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: dir * -32 }}
                transition={{ duration: 0.2 }}
                className="flex flex-col gap-5"
              >
                <div className="text-center">
                  <h1 className="font-display text-heading font-black text-cream italic">
                    {t('growth.onb.s3Title')}
                  </h1>
                  <p className="mt-1 text-small text-cream-dim">{t('growth.onb.s3Sub')}</p>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {STYLE_CHOICES.map((st) => {
                    const active = visualStyles.includes(st.id)
                    return (
                      <motion.button
                        key={st.id}
                        type="button"
                        whileHover={{ y: -4 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => {
                          setVisualStyles((prev) => toggleArr(prev, st.id, 4))
                          sfx('tick')
                        }}
                        className={`relative aspect-[3/4] cursor-pointer overflow-hidden rounded-2xl border-2 text-left transition-colors ${
                          active
                            ? 'border-marquee shadow-offset-onair'
                            : 'border-cream/15 opacity-75'
                        }`}
                      >
                        {hasAsset(st.asset) && (
                          <img
                            src={assetUrl(st.asset, 512)}
                            alt=""
                            className="absolute inset-0 size-full object-cover object-top"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/25 to-transparent" />
                        {active && (
                          <motion.span
                            initial={{ scale: 0.4 }}
                            animate={{ scale: 1 }}
                            className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-pill bg-marquee font-black text-micro text-ink"
                          >
                            ✓
                          </motion.span>
                        )}
                        <span className="absolute inset-x-2 bottom-2 font-display text-caption font-black text-cream">
                          {t(`growth.onb.styles.${st.id}`)}
                        </span>
                      </motion.button>
                    )
                  })}
                </div>

                <div className="flex flex-col gap-2">
                  <span className="font-display text-caption font-bold text-cream-dim">
                    {t('growth.onb.s3Genres')}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {GENRE_IDS.map((id) => {
                      const active = preferredGenres.includes(id)
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setPreferredGenres((prev) => toggleArr(prev, id, 5))
                            sfx('tick')
                          }}
                          className={`cursor-pointer rounded-pill border px-3 py-1.5 font-display text-caption font-bold transition-colors ${
                            active
                              ? 'border-marquee bg-marquee text-ink'
                              : 'border-cream/20 bg-ink-soft text-cream-dim hover:border-cream/50 hover:text-cream'
                          }`}
                        >
                          {t(`growth.onb.genres.${id}`)}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <span className="font-display text-caption font-bold text-cream-dim">
                    {t('growth.onb.s3CharTypes')}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {CHAR_TYPE_IDS.map((id) => {
                      const active = characterTypes.includes(id)
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setCharacterTypes((prev) => toggleArr(prev, id, 4))
                            sfx('tick')
                          }}
                          className={`cursor-pointer rounded-pill border px-3 py-1.5 font-display text-caption font-bold transition-colors ${
                            active
                              ? 'border-drama bg-drama text-cream'
                              : 'border-cream/20 bg-ink-soft text-cream-dim hover:border-drama/60 hover:text-cream'
                          }`}
                        >
                          {t(`growth.onb.charTypes.${id}`)}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="fixed inset-x-0 bottom-0 z-30 border-t border-cream/10 bg-ink/92 px-4 py-3 backdrop-blur-md">
                  <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
                    <span className="font-mono text-caption text-cream-dim tabular-nums">
                      {t('growth.onb.s3Count', {
                        g: preferredGenres.length,
                        c: characterTypes.length,
                      })}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => goTo(4)}
                        className="cursor-pointer px-3 font-display text-caption font-bold text-cream-dim hover:text-cream"
                      >
                        {t('growth.onb.skip')}
                      </button>
                      <Button
                        variant="primary"
                        size="md"
                        disabled={submitting}
                        onClick={() => void submitPreferences()}
                      >
                        {t('growth.onb.next')}
                      </Button>
                    </div>
                  </div>
                </div>
              </motion.section>
            )}

            {step === 4 && (
              <motion.section
                key="s4"
                initial={{ opacity: 0, x: dir * 32 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: dir * -32 }}
                transition={{ duration: 0.2 }}
                className="flex flex-col gap-5"
              >
                <div className="flex items-end gap-3 rounded-2xl border border-marquee/30 bg-ink-soft/85 p-3.5">
                  <motion.div
                    animate={{ y: [0, -3, 0] }}
                    transition={{
                      repeat: Number.POSITIVE_INFINITY,
                      duration: 3.8,
                      ease: 'easeInOut',
                    }}
                    className="relative size-20 shrink-0 overflow-hidden rounded-xl border border-marquee/40 bg-ink"
                  >
                    {(() => {
                      const imgId = isBlinking && host.blink ? host.blink : host.portrait
                      return hasAsset(imgId) ? (
                        <img
                          src={assetUrl(imgId as AssetId, 256)}
                          alt={hostName}
                          className="size-full object-cover object-top"
                        />
                      ) : null
                    })()}
                  </motion.div>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="font-display text-caption font-black text-marquee">
                      {hostName}
                    </span>
                    <p className="min-h-10 text-small text-cream">
                      {isTyping ? (
                        <span className="inline-flex gap-1 py-1">
                          <span className="size-2 animate-bounce rounded-full bg-cream-dim" />
                          <span className="size-2 animate-bounce rounded-full bg-cream-dim [animation-delay:0.1s]" />
                          <span className="size-2 animate-bounce rounded-full bg-cream-dim [animation-delay:0.2s]" />
                        </span>
                      ) : (
                        `“${hostLine.slice(0, typedLen)}”`
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="onb-nick"
                    className="font-display text-caption font-bold text-cream"
                  >
                    {t('growth.onb.s4NickLabel')}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="onb-nick"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      maxLength={32}
                      placeholder={t('growth.onb.s4NickPh')}
                      className="min-h-11 flex-1 rounded-xl border border-cream/20 bg-ink-soft px-4 text-small text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
                    />
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => {
                        const pick =
                          randomNames[Math.floor(Math.random() * randomNames.length)] ?? 'Mint'
                        setNickname(pick)
                        sfx('tick')
                      }}
                    >
                      🎲
                    </Button>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="font-display text-caption font-bold text-cream">
                    {t('growth.onb.s4PronounLabel')}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {PRONOUN_OPTIONS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          setPronoun(p)
                          sfx('tick')
                        }}
                        className={`cursor-pointer rounded-pill border px-3.5 py-1.5 font-display text-caption font-bold transition-colors ${
                          pronoun === p
                            ? 'border-marquee bg-marquee text-ink'
                            : 'border-cream/20 bg-ink-soft text-cream-dim hover:text-cream'
                        }`}
                      >
                        {t(`growth.onb.pronouns.${p}`)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="font-display text-caption font-bold text-cream">
                    {t('growth.onb.s4DobLabel')}
                  </span>
                  <DobPicker
                    value={born}
                    isTh={isTh}
                    minAge={minAge}
                    onChange={setBorn}
                    onTick={() => sfx('ratchet')}
                  />
                </div>

                {errMsg && (
                  <p className="text-center text-caption font-bold text-onair">{errMsg}</p>
                )}

                <Button
                  variant="primary"
                  size="lg"
                  disabled={!nickname.trim() || submitting}
                  onClick={() => void submitPersona()}
                >
                  {t('growth.onb.next')}
                </Button>
              </motion.section>
            )}

            {step === 5 && (
              <motion.section
                key="s5"
                initial={{ opacity: 0, x: dir * 32 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: dir * -32 }}
                transition={{ duration: 0.2 }}
                className="flex flex-col gap-5"
              >
                <h1 className="text-center font-display text-heading font-black text-balance text-cream italic">
                  {t('growth.onb.s5Title')}
                </h1>

                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-3 rounded-2xl border border-cream/15 bg-ink-soft p-4">
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-pill bg-marquee font-mono text-small font-black text-ink">
                        1
                      </span>
                      <span className="font-display text-small font-bold text-cream">
                        {t('growth.onb.s5Step1')}
                      </span>
                    </div>
                    <div className="flex gap-2 overflow-hidden">
                      {STYLE_CHOICES.map((st) => (
                        <div
                          key={st.id}
                          className="relative aspect-[3/4] w-20 shrink-0 overflow-hidden rounded-lg border border-cream/15"
                        >
                          {hasAsset(st.asset) && (
                            <img
                              src={assetUrl(st.asset, 256)}
                              alt=""
                              className="size-full object-cover object-top"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 rounded-2xl border border-cream/15 bg-ink-soft p-4">
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-pill bg-marquee font-mono text-small font-black text-ink">
                        2
                      </span>
                      <span className="font-display text-small font-bold text-cream">
                        {t('growth.onb.s5Step2')}
                      </span>
                    </div>
                    <span className="shrink-0 rounded-lg border border-marquee/40 bg-ink px-3 py-1.5 font-mono text-micro text-marquee">
                      Act 1 ›
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-4 rounded-2xl border border-marquee/40 bg-ink-soft p-4">
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-pill bg-marquee font-mono text-small font-black text-ink">
                        3
                      </span>
                      <span className="font-display text-small font-bold text-cream">
                        {t('growth.onb.s5Step3')}
                      </span>
                    </div>
                    <span className="shrink-0 animate-pulse rounded-pill border-2 border-marquee bg-marquee px-3.5 py-1.5 font-display text-caption font-black text-ink shadow-float">
                      {t('growth.onb.s5PlayBtn')}
                    </span>
                  </div>
                </div>

                <Button variant="primary" size="lg" onClick={() => goTo(6)} className="w-full">
                  {t('growth.onb.next')}
                </Button>
              </motion.section>
            )}

            {step === 6 && (
              <motion.section
                key="s6"
                initial={{ opacity: 0, x: dir * 32 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: dir * -32 }}
                transition={{ duration: 0.2 }}
                className="flex flex-col gap-5"
              >
                <div className="text-center">
                  <span className="inline-block rounded-pill bg-marquee/20 px-3 py-0.5 font-mono text-micro font-bold text-marquee">
                    {t('growth.source.bonus', { coins: LEGAL_CONFIG.sourceSurveyBonusCoins })}
                  </span>
                  <h1 className="mt-2 font-display text-heading font-black text-cream italic">
                    {t('growth.source.title')}
                  </h1>
                  <p className="mt-1 text-small text-cream-dim">{t('growth.source.subtitle')}</p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {SOURCE_CHANNELS.map((ch) => {
                    const active = sourceChannel === ch
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => {
                          setSourceChannel(ch)
                          sfx('tick')
                        }}
                        className={`cursor-pointer rounded-2xl border-2 px-4 py-3 font-display text-small font-bold transition-colors ${
                          active
                            ? 'border-marquee bg-marquee/15 text-marquee'
                            : 'border-cream/15 bg-ink-soft text-cream-dim hover:border-cream/40 hover:text-cream'
                        }`}
                      >
                        {t(`growth.source.channels.${ch}`)}
                      </button>
                    )
                  })}
                </div>

                <div className="flex flex-col gap-2">
                  <Button
                    variant="primary"
                    size="lg"
                    disabled={!sourceChannel}
                    onClick={() => void submitSource()}
                    className="w-full"
                  >
                    {t('growth.source.saveNext')}
                  </Button>
                  <button
                    type="button"
                    onClick={() => void submitSource()}
                    className="cursor-pointer py-2 font-display text-caption font-bold text-cream-dim hover:text-cream"
                  >
                    {t('growth.source.skip')}
                  </button>
                </div>
              </motion.section>
            )}

            {step === 7 && (
              <motion.section
                key="s7"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 22 }}
                className="flex flex-col items-center gap-5 text-center"
              >
                <div className="relative flex size-48 items-center justify-center sm:size-56">
                  {SPARKLES.map((sp) => (
                    <motion.span
                      key={sp.id}
                      aria-hidden="true"
                      initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
                      animate={{ x: sp.x, y: sp.y, scale: [0, 1.3, 0], opacity: [1, 1, 0] }}
                      transition={{ duration: 0.95, delay: sp.d, ease: 'easeOut' }}
                      className="pointer-events-none absolute size-2.5 rounded-full bg-marquee"
                    />
                  ))}
                  <motion.img
                    src="/onboarding-welcome-gift.jpg"
                    alt=""
                    initial={{ scale: 0.85, rotate: -4 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 240, damping: 18 }}
                    className="size-full rounded-3xl object-cover shadow-float"
                  />
                </div>

                <div className="flex flex-col items-center gap-1">
                  <span className="rounded-pill border border-marquee/60 bg-marquee/15 px-5 py-1.5 font-mono text-title font-black text-marquee tabular-nums">
                    +{coinCount} {t('growth.onb.s7Coins')}
                  </span>
                  <h1 className="mt-2 font-display text-heading font-black text-cream italic">
                    {t('growth.onb.s7Title')}
                  </h1>
                  <p className="text-small text-cream-dim">{t('growth.onb.s7Sub')}</p>
                </div>

                <div className="flex w-full flex-col gap-2 rounded-2xl border border-cream/15 bg-ink-soft/85 p-4">
                  <div className="flex items-center justify-between text-caption">
                    <span className="font-display font-bold text-cream">
                      {t('growth.onb.s7Streak')}
                    </span>
                    <span className="font-mono font-bold text-saved">1/7</span>
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                      <div
                        key={d}
                        className={`rounded-lg border py-2 font-mono text-micro font-bold ${
                          d === 1
                            ? 'border-marquee bg-marquee text-ink'
                            : d === 7
                              ? 'border-drama/50 bg-drama/15 text-drama'
                              : 'border-cream/10 bg-ink text-cream-dim'
                        }`}
                      >
                        D{d}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex w-full flex-col gap-2.5">
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={() => void finishWelcome(true)}
                    className="w-full"
                  >
                    {t('growth.onb.s7CtaHost', { name: hostName })}
                  </Button>
                  <button
                    type="button"
                    onClick={() => void finishWelcome(false)}
                    className="cursor-pointer py-2 font-display text-caption font-bold text-cream-dim hover:text-cream"
                  >
                    {t('growth.onb.s7Browse')}
                  </button>
                </div>
              </motion.section>
            )}
          </AnimatePresence>
        </main>
      </div>
    </MotionConfig>
  )
}
