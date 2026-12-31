import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import {
  LEGAL_CONFIG,
  PRONOUN_OPTIONS,
  type PronounOption,
  SOURCE_CHANNELS,
  type SourceChannel,
} from '@ep/contracts'
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useSearchParams } from 'wouter'
import { useCatalog } from '../features/catalog/useCatalog.ts'
import { loginPath } from '../features/entry/returnPath.ts'
import { ageFromIso, DobPicker } from '../features/onboarding/DobPicker.tsx'
import { SourceChannelIcon } from '../features/onboarding/SourceIcons.tsx'
import {
  readFirstTouchAttribution,
  setAnalyticsOptIn as saveAnalyticsOptIn,
} from '../lib/analytics.ts'
import { useSession } from '../lib/auth-client.ts'
import { IconCheck, IconChevron, IconDice, IconSearch, IconVolume } from '../ui/ExploreIcons.tsx'
import { LanguageSwitcher } from '../ui/LanguageSwitcher.tsx'

const PINNED_COUNTRIES = [
  { code: 'TH', label: 'Thailand', native: 'TH', minAge: 15 },
  { code: 'GB', label: 'United Kingdom', native: 'English', minAge: 15 },
  { code: 'US', label: 'United States', native: 'English', minAge: 14 },
  { code: 'VN', label: 'Vietnam', native: 'Tiếng Việt', minAge: 15 },
  { code: 'PH', label: 'Philippines', native: 'Filipino', minAge: 15 },
] as const

const OTHER_COUNTRIES = [
  { code: 'KR', label: 'South Korea', native: '한국어', minAge: 14 },
  { code: 'JP', label: 'Japan', native: '日本語', minAge: 15 },
  { code: 'TW', label: 'Taiwan', native: '繁體中文', minAge: 15 },
  { code: 'ID', label: 'Indonesia', native: 'Bahasa', minAge: 15 },
  { code: 'BR', label: 'Brazil', native: 'Português', minAge: 15 },
  { code: 'ES', label: 'Spain', native: 'Español', minAge: 16 },
  { code: 'MX', label: 'Mexico', native: 'Español', minAge: 15 },
  { code: 'DE', label: 'Germany', native: 'Deutsch', minAge: 16 },
  { code: 'FR', label: 'France', native: 'Français', minAge: 16 },
  { code: 'SG', label: 'Singapore', native: 'English', minAge: 15 },
  { code: 'MY', label: 'Malaysia', native: 'Melayu', minAge: 15 },
  { code: 'AU', label: 'Australia', native: 'English', minAge: 15 },
  { code: 'CA', label: 'Canada', native: 'English', minAge: 15 },
] as const

const STYLE_CHOICES = [
  { id: 'manhwa', asset: 'poster.astra-academy-cover', bg: '/onboarding/bg-manhwa.jpg' },
  {
    id: 'romance',
    asset: 'poster.saga-02-velvet-contract-cover',
    bg: '/onboarding/bg-romance.jpg',
  },
  { id: 'campus', asset: 'poster.saga-03-rain-bus-stop-cover', bg: '/onboarding/bg-campus.jpg' },
  { id: 'dark', asset: 'poster.saga-04-crimson-masquerade-cover', bg: '/onboarding/bg-dark.jpg' },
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
  { matchTag: string; portrait: string; blink?: string; bg: string }
> = {
  manhwa: {
    matchTag: '60-events',
    portrait: 'cast.astra.selena.neutral',
    blink: 'cast.astra.selena.blink',
    bg: '/onboarding/bg-manhwa.jpg',
  },
  romance: {
    matchTag: 'ceo',
    portrait: 'cast.saga02.kirin.neutral',
    bg: '/onboarding/bg-romance.jpg',
  },
  campus: {
    matchTag: 'campus',
    portrait: 'cast.saga03.mesa.neutral',
    bg: '/onboarding/bg-campus.jpg',
  },
  dark: {
    matchTag: 'vampire',
    portrait: 'cast.saga04.calix.neutral',
    bg: '/onboarding/bg-dark.jpg',
  },
}

const EASE = [0.22, 1, 0.36, 1] as const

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
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + delay)
      gain.gain.setValueAtTime(0.0001, now + delay)
      gain.gain.linearRampToValueAtTime(vol, now + delay + 0.008)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + delay)
      osc.stop(now + delay + dur + 0.02)
    }

    if (kind === 'tick') playTone(540, 0, 0.045, 0.035)
    else if (kind === 'ratchet') playTone(380, 0, 0.028, 0.028)
    else if (kind === 'pop') playTone(680, 0, 0.08, 0.03)
    else {
      playTone(523.25, 0, 0.16, 0.05)
      playTone(659.25, 0.08, 0.2, 0.05)
      playTone(783.99, 0.16, 0.3, 0.055)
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
  const reducedMotion = useReducedMotion()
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

  const [legalTab, setLegalTab] = useState<'terms' | 'privacy'>('terms')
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
  const [debouncedNick, setDebouncedNick] = useState(nickname)
  const [pronoun, setPronoun] = useState<PronounOption>('you')
  const [born, setBorn] = useState('2000-01-01')

  const [sourceChannel, setSourceChannel] = useState<SourceChannel | null>(null)
  const [sourceAwarded, setSourceAwarded] = useState(0)
  const [welcomeAlreadySeen, setWelcomeAlreadySeen] = useState(false)
  const [realWalletBalance, setRealWalletBalance] = useState<number | null>(null)

  const [isTyping, setIsTyping] = useState(false)
  const [typedLen, setTypedLen] = useState(999)
  const [isBlinking, setIsBlinking] = useState(false)
  const [coinCount, setCoinCount] = useState(0)
  const [parallaxX, setParallaxX] = useState(0)

  const sfx = useCallback(
    (kind: 'tick' | 'ratchet' | 'pop' | 'reward') => playMicroSfx(audioRef, sfxOn, kind),
    [sfxOn],
  )

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedNick(nickname.trim()), 420)
    return () => window.clearTimeout(id)
  }, [nickname])

  useEffect(() => {
    if (!session?.user) return
    fetch('/api/onboarding/state', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            minAge?: number
            country?: string | null
            nickname?: string | null
            welcomeSeen?: boolean
            walletBalance?: number
          } | null,
        ) => {
          if (!d) return
          if (d.minAge) setMinAge(d.minAge)
          if (d.country) setCountry(d.country)
          if (d.nickname && !nickname) setNickname(d.nickname)
          if (d.welcomeSeen) setWelcomeAlreadySeen(true)
          if (typeof d.walletBalance === 'number') setRealWalletBalance(d.walletBalance)
        },
      )
      .catch(() => undefined)
  }, [session?.user, nickname])

  const hostKey = (visualStyles[0] ?? 'manhwa') as keyof typeof HOST_META
  const host = HOST_META[hostKey] ?? HOST_META.manhwa
  const hostName = t(`growth.onb.hosts.${hostKey}.name`)
  const dobAge = ageFromIso(born)
  const hostLine = t(`growth.onb.hosts.${hostKey}.line`, {
    nick: debouncedNick || t('growth.onb.defaultNick'),
    pro: t(`growth.onb.pronouns.${pronoun}`),
  })

  useEffect(() => {
    if (step !== 4) return
    if (reducedMotion) {
      setIsTyping(false)
      setTypedLen(hostLine.length)
      return
    }
    setIsTyping(true)
    setTypedLen(0)
    let streamTimer = 0
    const pauseTimer = window.setTimeout(() => {
      setIsTyping(false)
      sfx('pop')
      let i = 0
      streamTimer = window.setInterval(() => {
        i += 2
        setTypedLen(i)
        if (i >= hostLine.length) window.clearInterval(streamTimer)
      }, 24)
    }, 260)
    return () => {
      window.clearTimeout(pauseTimer)
      window.clearInterval(streamTimer)
    }
  }, [step, hostLine, reducedMotion, sfx])

  useEffect(() => {
    if (!host.blink || step !== 4) return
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
          }, 135)
        },
        3200 + Math.random() * 2400,
      )
    }
    schedule()
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [host.blink, step])

  const displayCoinsTarget = welcomeAlreadySeen
    ? (realWalletBalance ?? LEGAL_CONFIG.welcomeBonusCoins)
    : (realWalletBalance ?? LEGAL_CONFIG.welcomeBonusCoins + sourceAwarded)

  useEffect(() => {
    if (step !== 8) return
    sfx('reward')
    navigator.vibrate?.([10, 28, 16])
    if (reducedMotion || welcomeAlreadySeen) {
      setCoinCount(displayCoinsTarget)
      return
    }
    setCoinCount(0)
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 680)
      const eased = 1 - (1 - p) ** 3
      setCoinCount(Math.round(displayCoinsTarget * eased))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [step, displayCoinsTarget, welcomeAlreadySeen, reducedMotion, sfx])

  const filteredCountries = useMemo(() => {
    const all = [...PINNED_COUNTRIES, ...OTHER_COUNTRIES]
    const q = countrySearch.trim().toLowerCase()
    if (!q) return all
    return all.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.native.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q),
    )
  }, [countrySearch])

  const goTo = (target: number) => {
    setDir(target >= step ? 1 : -1)
    setStep(target)
    setErrMsg(null)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  const allRequiredChecked = acceptTerms && acceptPrivacy && confirmAge
  const toggleAllRequired = (checked: boolean) => {
    setAcceptTerms(checked)
    setAcceptPrivacy(checked)
    setConfirmAge(checked)
    sfx('tick')
  }

  const submitConsent = async () => {
    if (!allRequiredChecked || submitting) return
    if (!session?.user) {
      navigate(loginPath('/onboarding'), { replace: true })
      return
    }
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
      if (res.status === 401) {
        navigate(loginPath('/onboarding'), { replace: true })
        return
      }
      if (!res.ok) throw new Error('consent_failed')
      saveAnalyticsOptIn(analyticsOptIn)
      try {
        window.sessionStorage.setItem(`ep.onb.ok.${session.user.id}`, '1')
      } catch {
        // ignore
      }
      sfx('tick')
      if (isFastTrack || isReconsent) {
        navigate(nextPath || '/', { replace: true })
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
    if (!nickname.trim() || dobAge < minAge || submitting) return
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
        const json = (await res.json().catch(() => ({}))) as { minAge?: number }
        setErrMsg(t('growth.onb.s4AgeErr', { min: json.minAge ?? minAge }))
        return
      }
      if (!res.ok) throw new Error('persona_failed')
      sfx('tick')
      goTo(6)
    } catch {
      setErrMsg(t('growth.onb.s4SaveErr'))
    } finally {
      setSubmitting(false)
    }
  }

  const submitSource = async () => {
    if (submitting) return
    setSubmitting(true)
    try {
      if (sourceChannel) {
        const res = await fetch('/api/onboarding/source', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel: sourceChannel }),
        })
        if (res.ok) {
          const json = (await res.json()) as { coinsAwarded?: number }
          const awarded = json.coinsAwarded ?? 0
          if (awarded > 0) {
            setSourceAwarded(awarded)
            setRealWalletBalance((cur) => (cur !== null ? cur + awarded : null))
          }
        }
        sfx('tick')
      }
      goTo(8)
    } finally {
      setSubmitting(false)
    }
  }

  const finishWelcome = async (toHostStory: boolean) => {
    await fetch('/api/onboarding/complete-welcome', {
      method: 'POST',
      credentials: 'include',
    }).catch(() => undefined)
    const matched = catalog?.items.find((it) => it.tags?.includes(host.matchTag))
    const fallback = catalog?.items.find((it) => Boolean(it.coverTypography))
    const targetId = matched?.id ?? fallback?.id
    navigate(toHostStory && targetId ? `/stories/${targetId}` : '/', { replace: true })
  }

  const toggleArr = (arr: string[], id: string, max: number) =>
    arr.includes(id) ? arr.filter((x) => x !== id) : arr.length < max ? [...arr, id] : arr

  const totalSteps = isFastTrack || isReconsent ? 1 : 8
  const randomNames = t('growth.onb.randomNames', { returnObjects: true }) as string[]
  const termsClauses = t('growth.legal.termsClauses', {
    returnObjects: true,
    age: minAge,
    hours: LEGAL_CONFIG.reportSlaHours,
    law: LEGAL_CONFIG.governingLaw,
  }) as Array<{ t: string; b: string }>

  const stepMotion = reducedMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, x: dir * 18 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: dir * -18 },
      }

  const hostImgId = isBlinking && host.blink ? host.blink : host.portrait
  const showAmbientBackdrop = step === 3 || step === 4

  // Fixed bottom bar primary button config (always anchored at the exact same bottom position!)
  const footerAction = (() => {
    switch (step) {
      case 1:
        return {
          label: t('growth.onb.s1Cta'),
          disabled: !allRequiredChecked || submitting,
          onClick: () => void submitConsent(),
        }
      case 2:
        return {
          label: t('growth.onb.next'),
          disabled: !country || submitting,
          onClick: () => void submitCountry(),
        }
      case 3:
        return {
          label: t('growth.onb.next'),
          disabled: submitting,
          onClick: () => void submitPreferences(),
        }
      case 4:
        return {
          label: t('growth.onb.next'),
          disabled: !nickname.trim() || submitting,
          onClick: () => {
            sfx('tick')
            goTo(5)
          },
        }
      case 5:
        return {
          label: t('growth.onb.next'),
          disabled: dobAge < minAge || submitting,
          onClick: () => void submitPersona(),
        }
      case 6:
        return {
          label: t('growth.onb.next'),
          disabled: false,
          onClick: () => {
            sfx('tick')
            goTo(7)
          },
        }
      case 7:
        return {
          label: sourceChannel ? t('growth.source.saveNext') : t('growth.onb.next'),
          disabled: submitting,
          onClick: () => void submitSource(),
        }
      default:
        return {
          label: t('growth.onb.s8StartCta'),
          disabled: false,
          onClick: () => void finishWelcome(true),
        }
    }
  })()

  const canSkip = step === 3 || step === 7
  const handleSkip = () => {
    if (step === 3) goTo(4)
    else if (step === 7) goTo(8)
  }

  return (
    <MotionConfig reducedMotion="user">
      <div
        onPointerMove={(e) => {
          if (reducedMotion || step !== 4) return
          setParallaxX((e.clientX / window.innerWidth - 0.5) * 8)
        }}
        className="relative flex min-h-dvh flex-col overflow-x-hidden bg-ink font-sans text-cream antialiased"
      >
        {/* Ultra-thin 2px progress line pinned to the very top edge */}
        <div className="fixed inset-x-0 top-0 z-40 h-[2px] bg-cream/[0.06]">
          <motion.div
            className="h-full origin-left bg-gradient-to-r from-onair/80 via-marquee to-marquee"
            animate={{ scaleX: step / totalSteps }}
            transition={{ type: 'spring', stiffness: 300, damping: 32 }}
          />
        </div>

        {/* Full-bleed Purist ambient stage backdrop on taste & character intro steps */}
        <AnimatePresence mode="wait">
          {showAmbientBackdrop && (
            <motion.div
              key={host.bg}
              initial={{ opacity: 0 }}
              animate={{ opacity: step === 4 ? 0.34 : 0.24 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.65, ease: 'easeOut' }}
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 z-0"
            >
              <img src={host.bg} alt="" className="size-full scale-105 object-cover blur-[2px]" />
              <div className="absolute inset-0 bg-gradient-to-b from-ink/80 via-ink/55 to-ink" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Minimal calm top navigation bar */}
        <header className="sticky top-0 z-30 mx-auto flex h-14 w-full max-w-2xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            {step > 1 && step < 8 ? (
              <button
                type="button"
                onClick={() => goTo(step - 1)}
                aria-label={t('growth.onb.back')}
                className="flex size-9 cursor-pointer items-center justify-center rounded-pill text-cream/70 transition-colors hover:bg-cream/[0.06] hover:text-cream"
              >
                <IconChevron size={18} direction="left" />
              </button>
            ) : (
              <span className="text-caption font-semibold tracking-wide text-cream/75">
                {LEGAL_CONFIG.brandName}
              </span>
            )}
            {step === 2 && (
              <span className="text-body font-medium text-cream">{t('growth.onb.s2Title')}</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {canSkip && (
              <button
                type="button"
                onClick={handleSkip}
                className="cursor-pointer rounded-pill px-3 py-1.5 text-caption font-medium text-cream/55 transition-colors hover:text-cream"
              >
                {t('growth.onb.skip')}
              </button>
            )}
            <LanguageSwitcher compact />
            <button
              type="button"
              onClick={() => setSfxOn((v) => !v)}
              aria-label={t('growth.onb.toggleSfx')}
              aria-pressed={sfxOn}
              className={`relative flex size-9 cursor-pointer items-center justify-center rounded-pill transition-colors ${
                sfxOn ? 'text-marquee' : 'text-cream/45 hover:text-cream/80'
              }`}
            >
              <IconVolume size={16} />
              {!sfxOn && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute h-[1.5px] w-4 -rotate-45 rounded-pill bg-current"
                />
              )}
            </button>
          </div>
        </header>

        {/* Scrollable single-focus content area with generous bottom clearance for fixed CTA bar */}
        <main className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-5 pt-4 pb-32 sm:px-6">
          <AnimatePresence mode="wait" custom={dir}>
            {/* STEP 1: Khui AI borderless inline legal reader + '*' required checkboxes + 1-click Select All */}
            {step === 1 && (
              <motion.section
                key="s1"
                {...stepMotion}
                transition={{ duration: 0.22, ease: EASE }}
                className="flex flex-col gap-5"
              >
                <div className="flex flex-col gap-3 text-center">
                  <h1 className="text-heading font-semibold tracking-[-0.015em] text-cream sm:text-heading">
                    {t('growth.onb.s1Title')}
                  </h1>
                  <div className="flex items-center justify-center gap-1" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={legalTab === 'terms'}
                      onClick={() => setLegalTab('terms')}
                      className={`cursor-pointer rounded-pill px-3.5 py-1.5 text-caption font-medium transition-colors ${
                        legalTab === 'terms'
                          ? 'bg-cream/[0.1] text-cream'
                          : 'text-cream/50 hover:text-cream/80'
                      }`}
                    >
                      {t('growth.onb.s1TabTerms')}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={legalTab === 'privacy'}
                      onClick={() => setLegalTab('privacy')}
                      className={`cursor-pointer rounded-pill px-3.5 py-1.5 text-caption font-medium transition-colors ${
                        legalTab === 'privacy'
                          ? 'bg-cream/[0.1] text-cream'
                          : 'text-cream/50 hover:text-cream/80'
                      }`}
                    >
                      {t('growth.onb.s1TabPrivacy')}
                    </button>
                    <a
                      href={legalTab === 'terms' ? '/terms' : '/privacy'}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-pill px-2.5 py-1.5 text-caption text-cream/45 transition-colors hover:text-cream/80"
                    >
                      {t('growth.onb.s1FullDoc')}
                    </a>
                  </div>
                </div>

                {/* Borderless scrollable legal copy directly on dark obsidian canvas */}
                <div className="relative">
                  <div className="flex max-h-[34dvh] flex-col gap-4 overflow-y-auto pr-2 pb-6 text-small leading-[1.7] text-cream/65 [scrollbar-width:thin]">
                    {legalTab === 'terms' ? (
                      termsClauses.map((clause) => (
                        <div key={clause.t}>
                          <p className="font-semibold text-cream/92">{clause.t}</p>
                          <p className="mt-1">{clause.b}</p>
                        </div>
                      ))
                    ) : (
                      <>
                        <div>
                          <p className="font-semibold text-cream/92">
                            {t('pages.privacy.s1Title')}
                          </p>
                          <p className="mt-1">{t('pages.privacy.s1Body')}</p>
                        </div>
                        <div>
                          <p className="font-semibold text-cream/92">
                            {t('pages.privacy.s4Title')}
                          </p>
                          <p className="mt-1">{t('pages.privacy.s4Body')}</p>
                        </div>
                        <div>
                          <p className="font-semibold text-cream/92">
                            {t('growth.legal.cookiesTitle')}
                          </p>
                          <p className="mt-1">{t('growth.legal.cookiesBody')}</p>
                        </div>
                      </>
                    )}
                  </div>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-ink to-transparent"
                  />
                </div>

                {/* Calm borderless consent checklist with '*' required indicator */}
                <div className="flex flex-col gap-2.5 border-t border-cream/[0.08] pt-4">
                  <label
                    htmlFor="c-all-req"
                    className={`flex cursor-pointer items-center justify-between rounded-md px-3.5 py-3 transition-colors ${
                      allRequiredChecked
                        ? 'bg-cream/[0.09]'
                        : 'bg-cream/[0.04] hover:bg-cream/[0.06]'
                    }`}
                  >
                    <input
                      id="c-all-req"
                      type="checkbox"
                      checked={allRequiredChecked}
                      onChange={(e) => toggleAllRequired(e.target.checked)}
                      className="sr-only"
                    />
                    <span className="text-small font-medium text-cream">
                      {t('growth.onb.s1AcceptAll')}
                    </span>
                    <CheckMark checked={allRequiredChecked} />
                  </label>

                  <div className="flex flex-col gap-1.5 px-1">
                    {[
                      {
                        id: 'c-terms',
                        checked: acceptTerms,
                        set: setAcceptTerms,
                        req: true,
                        label: t('growth.onb.s1Terms'),
                      },
                      {
                        id: 'c-privacy',
                        checked: acceptPrivacy,
                        set: setAcceptPrivacy,
                        req: true,
                        label: t('growth.onb.s1Privacy'),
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
                      <label
                        key={item.id}
                        htmlFor={item.id}
                        className="flex cursor-pointer items-center gap-3 py-1.5 text-small text-cream/80 transition-colors hover:text-cream"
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
                        <CheckMark checked={item.checked} />
                        <span>
                          {item.label}
                          {item.req && <span className="ml-1 text-marquee">*</span>}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                {errMsg && <p className="text-center text-caption text-onair">{errMsg}</p>}
              </motion.section>
            )}

            {/* STEP 2: Country selector (Khui AI calm surface, zero raw flag emojis) */}
            {step === 2 && (
              <motion.section
                key="s2"
                {...stepMotion}
                transition={{ duration: 0.22, ease: EASE }}
                className="flex flex-col gap-3.5"
              >
                <div className="relative">
                  <IconSearch
                    size={16}
                    className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-cream/40"
                  />
                  <input
                    type="search"
                    value={countrySearch}
                    onChange={(e) => setCountrySearch(e.target.value)}
                    placeholder={t('growth.onb.s2Search')}
                    className="h-12 w-full rounded-md bg-cream/[0.05] pr-4 pl-11 text-small text-cream placeholder:text-cream/40 focus-visible:ring-1 focus-visible:ring-cream/30 focus-visible:outline-none"
                  />
                </div>

                <div className="flex max-h-[54dvh] flex-col gap-2 overflow-y-auto p-0.5 pr-1.5 [scrollbar-width:thin]">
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
                        className={`flex h-13 shrink-0 cursor-pointer items-center justify-between gap-3 rounded-md px-4 text-left transition-all ${
                          active
                            ? 'bg-cream/[0.09] text-cream ring-1 ring-cream/45'
                            : 'bg-cream/[0.03] text-cream/80 hover:bg-cream/[0.06] hover:text-cream'
                        }`}
                      >
                        <span className="flex items-center gap-3 text-small font-medium">
                          <span className="inline-flex h-5 w-7 shrink-0 items-center justify-center overflow-hidden rounded-tail bg-cream/[0.06] ring-1 ring-cream/15">
                            <img
                              src={`/flags/${c.code.toLowerCase()}.svg`}
                              alt=""
                              loading="lazy"
                              className="size-full object-cover"
                            />
                          </span>
                          {c.label}
                        </span>
                        <span className="flex items-center gap-2.5 text-caption text-cream/50">
                          {c.native}
                          {active && (
                            <span className="flex size-5 items-center justify-center rounded-pill bg-cream text-ink">
                              <IconCheck size={12} />
                            </span>
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </motion.section>
            )}

            {/* STEP 3: Taste Selection + Live Purist Ambient Backdrop Cross-Fade */}
            {step === 3 && (
              <motion.section
                key="s3"
                {...stepMotion}
                transition={{ duration: 0.22, ease: EASE }}
                className="flex flex-col gap-6"
              >
                <div className="text-center">
                  <h1 className="text-heading font-semibold tracking-[-0.015em] text-cream">
                    {t('growth.onb.s3Title')}
                  </h1>
                  <p className="mt-1.5 text-small text-cream/55">{t('growth.onb.s3Sub')}</p>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {STYLE_CHOICES.map((st, idx) => {
                    const active = visualStyles.includes(st.id)
                    return (
                      <motion.button
                        key={st.id}
                        type="button"
                        initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.24, delay: idx * 0.04, ease: EASE }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => {
                          setVisualStyles((prev) => {
                            if (prev[0] === st.id && prev.length === 1) return prev
                            return [st.id, ...prev.filter((x) => x !== st.id)].slice(0, 4)
                          })
                          sfx('tick')
                        }}
                        className={`relative aspect-[3/4] cursor-pointer overflow-hidden rounded-card text-left transition-all ${
                          active
                            ? 'ring-2 ring-cream/85'
                            : 'opacity-70 ring-1 ring-cream/10 hover:opacity-95'
                        }`}
                      >
                        {hasAsset(st.asset) && (
                          <img
                            src={assetUrl(st.asset, 512)}
                            alt=""
                            className="absolute inset-0 size-full object-cover object-top"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/20 to-transparent" />
                        {active && (
                          <span className="absolute top-2.5 right-2.5 flex size-5 items-center justify-center rounded-pill bg-cream text-ink">
                            <IconCheck size={12} />
                          </span>
                        )}
                        <span className="absolute inset-x-2.5 bottom-2.5 text-caption font-medium text-cream">
                          {t(`growth.onb.styles.${st.id}`)}
                        </span>
                      </motion.button>
                    )
                  })}
                </div>

                <div className="flex flex-col gap-2.5">
                  <span className="text-caption font-medium text-cream/55">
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
                          className={`cursor-pointer rounded-pill px-3.5 py-2 text-caption font-medium transition-all ${
                            active
                              ? 'bg-cream text-ink'
                              : 'bg-cream/[0.05] text-cream/75 hover:bg-cream/[0.09] hover:text-cream'
                          }`}
                        >
                          {t(`growth.onb.genres.${id}`)}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  <span className="text-caption font-medium text-cream/55">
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
                          className={`cursor-pointer rounded-pill px-3.5 py-2 text-caption font-medium transition-all ${
                            active
                              ? 'bg-cream text-ink'
                              : 'bg-cream/[0.05] text-cream/75 hover:bg-cream/[0.09] hover:text-cream'
                          }`}
                        >
                          {t(`growth.onb.charTypes.${id}`)}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </motion.section>
            )}

            {/* STEP 4: Atmospheric Living Character Stage + Nickname & Pronoun (Zero boxed AI slop!) */}
            {step === 4 && (
              <motion.section
                key="s4"
                {...stepMotion}
                transition={{ duration: 0.24, ease: EASE }}
                className="flex flex-col gap-6"
              >
                {/* Frameless floating character portrait over Purist atmospheric backdrop */}
                <div className="flex flex-col items-center text-center">
                  <motion.div
                    animate={
                      reducedMotion
                        ? undefined
                        : { y: [0, -3, 0], scale: [1, 1.015, 1], x: parallaxX }
                    }
                    transition={{
                      y: { repeat: Number.POSITIVE_INFINITY, duration: 4.4, ease: 'easeInOut' },
                      scale: { repeat: Number.POSITIVE_INFINITY, duration: 4.4, ease: 'easeInOut' },
                      x: { type: 'spring', stiffness: 110, damping: 20 },
                    }}
                    className="relative h-56 w-52 overflow-hidden sm:h-64 sm:w-56 [mask-image:linear-gradient(to_bottom,black_74%,transparent_100%)]"
                  >
                    {hasAsset(hostImgId) && (
                      <img
                        src={assetUrl(hostImgId as AssetId, 512)}
                        alt={hostName}
                        className="size-full object-contain object-bottom"
                      />
                    )}
                  </motion.div>

                  <span className="-mt-2 text-caption font-medium tracking-[0.06em] text-marquee/90 uppercase">
                    {hostName}
                  </span>

                  {/* Clean cinematic spoken line — no green dot, no rectangular chat box */}
                  <p className="mt-2 min-h-12 max-w-md text-body leading-relaxed font-normal text-cream/90">
                    {isTyping ? (
                      <span className="inline-flex items-center gap-1.5 py-2">
                        <span className="size-1.5 animate-bounce rounded-pill bg-cream/60" />
                        <span className="size-1.5 animate-bounce rounded-pill bg-cream/60 [animation-delay:0.12s]" />
                        <span className="size-1.5 animate-bounce rounded-pill bg-cream/60 [animation-delay:0.24s]" />
                      </span>
                    ) : (
                      <span>
                        “{hostLine.slice(0, typedLen)}”
                        {typedLen < hostLine.length && (
                          <span
                            aria-hidden="true"
                            className="ml-0.5 inline-block h-4 w-[1.5px] animate-pulse bg-marquee align-middle"
                          />
                        )}
                      </span>
                    )}
                  </p>
                </div>

                {/* Calm nickname & pronoun inputs */}
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <label htmlFor="onb-nick" className="text-caption font-medium text-cream/65">
                      {t('growth.onb.s4Heading')}
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="onb-nick"
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                        maxLength={32}
                        placeholder={t('growth.onb.s4NickPh')}
                        className="h-12 flex-1 rounded-md bg-cream/[0.06] px-4 text-body text-cream placeholder:text-cream/35 focus-visible:ring-1 focus-visible:ring-cream/35 focus-visible:outline-none"
                      />
                      <button
                        type="button"
                        aria-label={t('growth.onb.s4RandomNick')}
                        onClick={() => {
                          const pick =
                            randomNames[Math.floor(Math.random() * randomNames.length)] ?? 'Mint'
                          setNickname(pick)
                          sfx('tick')
                        }}
                        className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-md bg-cream/[0.06] text-cream/75 transition-colors hover:bg-cream/[0.11] hover:text-cream"
                      >
                        <IconDice size={18} />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="text-caption font-medium text-cream/65">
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
                          className={`cursor-pointer rounded-pill px-4 py-2 text-small font-medium transition-all ${
                            pronoun === p
                              ? 'bg-cream text-ink'
                              : 'bg-cream/[0.05] text-cream/75 hover:bg-cream/[0.09] hover:text-cream'
                          }`}
                        >
                          {t(`growth.onb.pronouns.${p}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.section>
            )}

            {/* STEP 5: Dedicated Date of Birth screen (XChat / Ladder frameless wheel) */}
            {step === 5 && (
              <motion.section
                key="s5"
                {...stepMotion}
                transition={{ duration: 0.22, ease: EASE }}
                className="flex flex-col gap-8"
              >
                <div className="text-center">
                  <h1 className="text-heading font-semibold tracking-[-0.015em] text-cream">
                    {t('growth.onb.s5DobHeading')}
                  </h1>
                  <p className="mt-1.5 text-small text-cream/55">{t('growth.onb.s5DobSub')}</p>
                </div>

                <DobPicker
                  value={born}
                  isTh={isTh}
                  minAge={minAge}
                  onChange={setBorn}
                  onTick={() => sfx('ratchet')}
                />

                {errMsg && <p className="text-center text-caption text-onair">{errMsg}</p>}
              </motion.section>
            )}

            {/* STEP 6: Authentic Khui AI 3-Step Visual Walkthrough with miniature phone UI spotlight */}
            {step === 6 && (
              <motion.section
                key="s6"
                {...stepMotion}
                transition={{ duration: 0.22, ease: EASE }}
                className="flex flex-col gap-5"
              >
                <h1 className="mx-auto max-w-xs text-center text-heading leading-snug font-semibold tracking-[-0.015em] text-cream">
                  {t('growth.onb.s5Title')}
                </h1>

                <div className="flex flex-col gap-3">
                  {/* Card 1: Real story card gallery with titles */}
                  <div className="flex flex-col gap-3.5 rounded-card bg-cream/[0.04] p-4">
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-pill bg-gradient-to-br from-onair/80 via-marquee to-marquee text-caption font-bold text-ink">
                        1
                      </span>
                      <span className="text-small font-medium text-cream/92">
                        {t('growth.onb.s5Step1')}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {STYLE_CHOICES.map((st) => (
                        <div key={st.id} className="flex flex-col gap-1">
                          <div className="relative aspect-[3/4] overflow-hidden rounded-sm">
                            {hasAsset(st.asset) && (
                              <img
                                src={assetUrl(st.asset, 256)}
                                alt=""
                                className="size-full object-cover object-top"
                              />
                            )}
                          </div>
                          <span className="truncate text-micro font-medium text-cream/75">
                            {t(`growth.onb.styles.${st.id}`)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Card 2: Miniature phone preview showing story detail & Act 1 */}
                  <div className="flex items-center justify-between gap-4 overflow-hidden rounded-card bg-cream/[0.04] p-4">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-pill bg-gradient-to-br from-onair/80 via-marquee to-marquee text-caption font-bold text-ink">
                        2
                      </span>
                      <span className="text-small leading-snug font-medium text-cream/92">
                        {t('growth.onb.s5Step2')}
                      </span>
                    </div>
                    <div className="relative h-28 w-24 shrink-0 overflow-hidden rounded-md bg-ink ring-1 ring-cream/12">
                      {hasAsset(STYLE_CHOICES[0].asset) && (
                        <img
                          src={assetUrl(STYLE_CHOICES[0].asset, 256)}
                          alt=""
                          className="h-16 w-full object-cover object-top opacity-85"
                        />
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink via-ink/95 to-transparent p-2">
                        <div className="h-1.5 w-14 rounded-pill bg-cream/70" />
                        <div className="mt-1 h-1 w-10 rounded-pill bg-cream/30" />
                      </div>
                    </div>
                  </div>

                  {/* Card 3: Miniature phone preview with amber spotlight ring pointing to Play */}
                  <div className="flex items-center justify-between gap-4 overflow-hidden rounded-card bg-cream/[0.04] p-4">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-pill bg-gradient-to-br from-onair/80 via-marquee to-marquee text-caption font-bold text-ink">
                        3
                      </span>
                      <span className="text-small leading-snug font-medium text-cream/92">
                        {t('growth.onb.s5Step3')}
                      </span>
                    </div>
                    <div className="relative flex h-28 w-24 shrink-0 items-center justify-center overflow-hidden rounded-md bg-ink ring-1 ring-cream/12">
                      {hasAsset(STYLE_CHOICES[1].asset) && (
                        <img
                          src={assetUrl(STYLE_CHOICES[1].asset, 256)}
                          alt=""
                          className="absolute inset-0 size-full object-cover object-top opacity-35"
                        />
                      )}
                      <span className="relative z-10 flex size-13 items-center justify-center rounded-pill bg-gradient-to-br from-onair/80 via-marquee to-marquee text-micro font-semibold text-ink ring-4 ring-marquee/25">
                        {t('growth.onb.s5PlayBtn')}
                      </span>
                    </div>
                  </div>
                </div>
              </motion.section>
            )}

            {/* STEP 7: Dedicated Attribution Survey screen (QUITTR + Open Mobbin iOS pattern) */}
            {step === 7 && (
              <motion.section
                key="s7"
                {...stepMotion}
                transition={{ duration: 0.22, ease: EASE }}
                className="flex flex-col gap-6"
              >
                <div className="text-center">
                  <h1 className="text-heading font-semibold tracking-[-0.015em] text-cream">
                    {t('growth.source.title')}
                  </h1>
                  <p className="mt-1.5 text-small text-cream/55">
                    {t('growth.source.subtitle')}{' '}
                    <span className="font-medium text-marquee">
                      ({t('growth.source.bonus', { coins: LEGAL_CONFIG.sourceSurveyBonusCoins })})
                    </span>
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {SOURCE_CHANNELS.map((ch) => {
                    const active = sourceChannel === ch
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => {
                          setSourceChannel((cur) => (cur === ch ? null : ch))
                          sfx('tick')
                        }}
                        className={`flex h-13 cursor-pointer items-center justify-between gap-3 rounded-pill px-4 text-left transition-all ${
                          active
                            ? 'bg-cream/[0.11] text-cream ring-1 ring-cream/50'
                            : 'bg-cream/[0.04] text-cream/80 hover:bg-cream/[0.07] hover:text-cream'
                        }`}
                      >
                        <span className="flex items-center gap-3 text-small font-medium">
                          <span
                            className={`flex size-8 items-center justify-center rounded-pill ${
                              active ? 'bg-cream text-ink' : 'bg-cream/[0.07] text-cream/80'
                            }`}
                          >
                            <SourceChannelIcon channel={ch} size={16} />
                          </span>
                          {t(`growth.source.channels.${ch}`)}
                        </span>
                        {active && (
                          <span className="flex size-5 items-center justify-center rounded-pill bg-cream text-ink">
                            <IconCheck size={12} />
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </motion.section>
            )}

            {/* STEP 8: Emotional Welcome Reward (Khui AI + pillowtalk + Bespoke Purist 3D Assets) */}
            {step === 8 && (
              <motion.section
                key="s8"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3, ease: EASE }}
                className="flex flex-col items-center gap-6 text-center"
              >
                <div>
                  <p className="text-small font-medium text-cream/60">
                    {t('growth.onb.s8WelcomePre')}
                  </p>
                  <h1 className="mt-0.5 text-title font-semibold tracking-[-0.015em] text-cream">
                    {LEGAL_CONFIG.brandName}
                  </h1>
                </div>

                {/* Bespoke Purist 3D Welcome Emblem in a circular medallion (zero square shadow edges!) */}
                <div className="relative flex size-44 items-center justify-center sm:size-48">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-1 rounded-pill bg-marquee/20 blur-2xl"
                  />
                  <motion.div
                    initial={reducedMotion ? false : { scale: 0.88, y: 10 }}
                    animate={{ scale: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 220, damping: 20 }}
                    className="relative z-10 size-40 overflow-hidden rounded-pill ring-1 ring-cream/15 shadow-float sm:size-44"
                  >
                    <img
                      src="/onboarding/welcome-emblem.webp"
                      alt=""
                      className="size-full scale-105 object-cover"
                    />
                  </motion.div>
                </div>

                {/* Warm golden pill with bespoke Purist 3D Coin */}
                <div className="flex flex-col items-center gap-2">
                  <div className="inline-flex items-center gap-2 rounded-pill bg-gradient-to-r from-onair/80 via-marquee to-marquee px-5 py-2 text-ink shadow-float">
                    <span className="text-lead font-bold tracking-tight tabular-nums">
                      {welcomeAlreadySeen ? '' : '+ '}
                      {coinCount} {t('growth.onb.s7Coins')}
                    </span>
                    <span className="size-6 overflow-hidden rounded-pill ring-1 ring-ink/15">
                      <img
                        src="/onboarding/icon-coin.webp"
                        alt=""
                        className="size-full scale-115 object-cover"
                      />
                    </span>
                  </div>
                  <p className="text-small text-cream/60">
                    {welcomeAlreadySeen
                      ? t('growth.onb.s7Returning')
                      : t('growth.onb.s8GiftClaimed', { coins: coinCount })}
                  </p>
                </div>

                {/* Clean 2-card value breakdown with Purist 3D icons (NO cluttered 1/7 table!) */}
                <div className="flex w-full flex-col gap-2.5 text-left">
                  <div className="flex items-center gap-3.5 rounded-card bg-cream/[0.04] p-4">
                    <img
                      src="/onboarding/icon-chat.webp"
                      alt=""
                      className="size-11 shrink-0 object-contain"
                    />
                    <div className="min-w-0">
                      <p className="text-small font-semibold text-cream">
                        {t('growth.onb.s8Benefit1Title')}
                      </p>
                      <p className="mt-0.5 text-caption text-cream/55">
                        {t('growth.onb.s8Benefit1Sub')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3.5 rounded-card bg-cream/[0.04] p-4">
                    <span className="size-11 shrink-0 overflow-hidden rounded-md bg-ink/40">
                      <img
                        src="/onboarding/icon-gift.webp"
                        alt=""
                        className="size-full scale-105 object-cover"
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="text-small font-semibold text-cream">
                        {t('growth.onb.s8Benefit2Title')}
                      </p>
                      <p className="mt-0.5 text-caption text-cream/55">
                        {t('growth.onb.s8Benefit2Sub')}
                      </p>
                    </div>
                  </div>
                </div>
              </motion.section>
            )}
          </AnimatePresence>
        </main>

        {/* FIXED BOTTOM ACTION BAR — stays anchored at the exact same Y position on every single step! */}
        <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-cream/[0.07] bg-ink/90 px-5 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-lg flex-col items-center gap-2">
            <button
              type="button"
              disabled={footerAction.disabled}
              onClick={footerAction.onClick}
              className="flex h-12 w-full cursor-pointer items-center justify-center rounded-md bg-gradient-to-r from-onair/80 via-marquee to-marquee text-body font-semibold text-ink transition-all hover:brightness-105 active:scale-[0.99] disabled:pointer-events-none disabled:bg-cream/[0.08] disabled:bg-none disabled:text-cream/35"
            >
              {footerAction.label}
            </button>
            {step === 8 && (
              <button
                type="button"
                onClick={() => void finishWelcome(false)}
                className="cursor-pointer py-1 text-caption font-medium text-cream/50 transition-colors hover:text-cream/85"
              >
                {t('growth.onb.s7Browse')}
              </button>
            )}
          </div>
        </footer>
      </div>
    </MotionConfig>
  )
}

function CheckMark({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-5 shrink-0 items-center justify-center rounded-sm border transition-colors ${
        checked ? 'border-cream bg-cream text-ink' : 'border-cream/30 bg-transparent'
      }`}
    >
      {checked && <IconCheck size={13} />}
    </span>
  )
}
