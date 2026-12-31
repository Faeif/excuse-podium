import {
  affinityTierFor,
  type ResolvedSagaFrame,
  SAGA_MODEL_DISPLAY,
  SAGA_TTS_STYLES,
  type SagaCameraMove,
  type SagaChoice,
  type SagaModelTier,
  type SagaPersona,
  type SagaSessionState,
  type SagaTimeOfDay,
  type SagaTtsStyle,
} from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { getAppLocale } from '../../app/i18n.ts'
import { CoinShopModal } from '../../components/CoinShopModal.tsx'
import { useSession } from '../../lib/auth-client.ts'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { IconBook, IconEyeOff, IconMenu, IconX } from '../../ui/ExploreIcons.tsx'
import { Button } from '../../ui/index.ts'
import { noteCoinsSpent, useCoinWallet } from '../../voice/useCoinWallet.ts'
import { loginPath } from '../entry/returnPath.ts'
import { NovelReader } from './NovelReader.tsx'
import { RoutePickerOverlay } from './RoutePickerOverlay.tsx'
import {
  EventGraphModal,
  MakeClipModal,
  MediaGalleryModal,
  ModelTierModal,
  OutOfCoinsModal,
  PersonaModal,
  SignInToContinueModal,
} from './SagaModals.tsx'
import {
  fetchSagaSession,
  fetchSagaTtsUrl,
  forkSagaSession,
  type PublicSagaOpeningRoute,
  type PublicSagaSpec,
  streamSagaTurn,
} from './sagaApi.ts'
import { sagaAudio } from './sagaAudio.ts'

const ACCENT_TONE_CLASS = {
  marquee: {
    border: 'border-marquee',
    badge: 'border-marquee/50 text-marquee bg-marquee/15',
    bar: 'bg-marquee',
  },
  onair: {
    border: 'border-onair',
    badge: 'border-onair/50 text-cream bg-onair/25',
    bar: 'bg-onair',
  },
  logic: {
    border: 'border-logic',
    badge: 'border-logic/50 text-cream bg-logic/25',
    bar: 'bg-logic',
  },
  drama: {
    border: 'border-drama',
    badge: 'border-drama/50 text-cream bg-drama/25',
    bar: 'bg-drama',
  },
  saved: {
    border: 'border-saved',
    badge: 'border-saved/50 text-cream bg-saved/25',
    bar: 'bg-saved',
  },
  chaos: {
    border: 'border-chaos',
    badge: 'border-chaos/50 text-cream bg-chaos/25',
    bar: 'bg-chaos',
  },
} as const

const FALLBACK_TONES = ['logic', 'onair', 'drama', 'saved', 'chaos', 'marquee'] as const

function speakerAccentFor(speakerId: string, saga: PublicSagaSpec) {
  if (!speakerId || speakerId === 'player') return ACCENT_TONE_CLASS.marquee
  const cast = saga.castVoices[speakerId] ?? saga.castVoices[speakerId.toLowerCase()]
  if (cast?.accentTone) return ACCENT_TONE_CLASS[cast.accentTone]
  let hash = 0
  for (let i = 0; i < speakerId.length; i += 1) hash = (hash * 31 + speakerId.charCodeAt(i)) >>> 0
  return ACCENT_TONE_CLASS[FALLBACK_TONES[hash % FALLBACK_TONES.length] ?? 'marquee']
}

const FONT_SIZE_CLASS = {
  sm: 'text-body leading-[1.75] sm:text-lead',
  md: 'text-lead leading-[1.8] sm:text-title',
  lg: 'text-title leading-[1.75] sm:text-heading',
} as const

const TIME_TINT: Record<SagaTimeOfDay, string> = {
  morning: 'from-logic/20 via-transparent to-ink/90',
  noon: 'from-transparent via-transparent to-ink/88',
  sunset: 'from-chaos/30 via-drama/10 to-ink/92',
  midnight: 'from-ink/45 via-logic/15 to-ink/95',
}

const CAMERA_CLASS: Record<SagaCameraMove, string> = {
  normal: 'saga-cam-normal',
  slow_zoom: 'saga-cam-slow-zoom',
  close_up: 'saga-cam-close-up',
  pan_left: 'saga-cam-pan-left',
  pan_right: 'saga-cam-pan-right',
  shake: 'saga-cam-shake',
  flash: 'saga-cam-normal',
  dutch_left: 'saga-cam-dutch-left',
  dutch_right: 'saga-cam-dutch-right',
  push_in_dramatic: 'saga-cam-push-in',
  pull_back_wide: 'saga-cam-pull-back',
  whip_pan: 'saga-cam-whip-pan',
  over_shoulder: 'saga-cam-over-shoulder',
}

const ATMOSPHERE_DOTS = [
  { id: 'd1', left: '12%', delay: '0s', dur: '10s' },
  { id: 'd2', left: '26%', delay: '2.4s', dur: '12s' },
  { id: 'd3', left: '44%', delay: '1.1s', dur: '9.5s' },
  { id: 'd4', left: '63%', delay: '3.6s', dur: '11.5s' },
  { id: 'd5', left: '78%', delay: '0.8s', dur: '10.8s' },
  { id: 'd6', left: '91%', delay: '4.1s', dur: '13s' },
] as const

const AUTO_SPEEDS = [0, 1, 1.5, 2] as const
const VOICE_SPEEDS = [0.85, 1, 1.15, 1.3] as const
const TYPEWRITER_CHAR_MS = { instant: 0, fast: 12, normal: 24 } as const

function formatClock(minutes: number): string {
  const wrapped = ((minutes % 1440) + 1440) % 1440
  const hh = String(Math.floor(wrapped / 60)).padStart(2, '0')
  const mm = String(wrapped % 60).padStart(2, '0')
  return `${hh}:${mm}`
}

/** GPU-accelerated image pre-warmer: decodes upcoming frames off-main-thread before tap. */
function prewarmImages(urls: readonly (string | undefined)[]): void {
  if (typeof window === 'undefined') return
  for (const url of urls) {
    if (!url) continue
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    void img.decode?.().catch(() => {})
  }
}

/** Randomized human eye-blink timer (135ms blink every 3.4-5.6s + occasional double-blink). */
function useHumanBlink(enabled: boolean): boolean {
  const [blinking, setBlinking] = useState(false)
  useEffect(() => {
    if (!enabled) {
      setBlinking(false)
      return
    }
    let alive = true
    let t1: number | undefined
    let t2: number | undefined
    let t3: number | undefined

    const schedule = () => {
      const waitMs = 3400 + Math.floor(Math.random() * 2200)
      t1 = window.setTimeout(() => {
        if (!alive) return
        setBlinking(true)
        t2 = window.setTimeout(() => {
          if (!alive) return
          setBlinking(false)
          if (Math.random() < 0.22) {
            t3 = window.setTimeout(() => {
              if (!alive) return
              setBlinking(true)
              t2 = window.setTimeout(() => {
                if (!alive) return
                setBlinking(false)
                schedule()
              }, 120)
            }, 140)
          } else {
            schedule()
          }
        }, 135)
      }, waitMs)
    }
    schedule()
    return () => {
      alive = false
      if (t1) window.clearTimeout(t1)
      if (t2) window.clearTimeout(t2)
      if (t3) window.clearTimeout(t3)
    }
  }, [enabled])
  return blinking
}

function LivingCharacterSprite({
  src,
  blinkSrc,
  alt,
  focused,
  side,
  closeUp,
  expression,
}: {
  src: string
  blinkSrc?: string | undefined
  alt: string
  focused: boolean
  side: 'center' | 'left' | 'right'
  closeUp: boolean
  expression?: string | undefined
}) {
  const blinking = useHumanBlink(Boolean(blinkSrc))
  const posClass =
    side === 'center'
      ? 'left-1/2 -translate-x-1/2'
      : side === 'left'
        ? 'left-[4%] sm:left-[12%] md:left-[16%]'
        : 'right-[4%] sm:right-[12%] md:right-[16%]'

  const targetScale = focused ? (closeUp ? 1.13 : 1.03) : 0.93
  const expr = (expression ?? '').toLowerCase()
  const isBlush = /(blush|shy|sweet|whisper)/.test(expr)
  const isShock = /(shock|surprised|angry)/.test(expr)
  const yAnim = isShock ? [0, -10, 0] : isBlush ? [0, -3, 0, -2, 0] : [0, -4, 0]
  const rotateAnim = isBlush ? [0, -0.8, 0.8, 0] : [0]

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 18, scale: focused ? 0.98 : 0.92 }}
      animate={{
        opacity: focused ? 1 : 0.72,
        y: yAnim,
        rotate: rotateAnim,
        scale: targetScale,
        filter: focused ? 'brightness(1)' : 'brightness(0.66)',
      }}
      exit={{ opacity: 0, y: 12 }}
      transition={{
        opacity: { duration: 0.24 },
        scale: { duration: 0.34, ease: [0.22, 1, 0.36, 1] },
        y: {
          duration: isShock ? 0.36 : 4.4,
          repeat: isShock ? 0 : Number.POSITIVE_INFINITY,
          ease: 'easeInOut',
        },
        rotate: {
          duration: 3.6,
          repeat: isBlush ? Number.POSITIVE_INFINITY : 0,
          ease: 'easeInOut',
        },
      }}
      className={`pointer-events-none absolute bottom-0 ${posClass} ${focused ? 'z-20' : 'z-10'} flex h-[68dvh] max-h-[820px] w-[72vw] max-w-[460px] items-end justify-center sm:h-[74dvh]`}
    >
      {isBlush && focused && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 bottom-1/3 h-40 rounded-full bg-drama/20 blur-3xl"
        />
      )}
      <div className="relative flex size-full items-end justify-center">
        <img
          src={src}
          alt={alt}
          decoding="async"
          className="max-h-full max-w-full object-contain object-bottom drop-shadow-2xl transition-opacity duration-180"
        />
        {blinkSrc && (
          <img
            src={blinkSrc}
            alt=""
            aria-hidden="true"
            decoding="async"
            style={{ clipPath: 'inset(10% 16% 56% 16% round 28px)' }}
            className={`pointer-events-none absolute inset-x-0 bottom-0 mx-auto max-h-full max-w-full object-contain object-bottom transition-opacity duration-75 ${
              blinking ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}
      </div>
    </motion.div>
  )
}

export function SagaPlayStage({
  storyId,
  title,
  saga,
  home,
}: {
  storyId: string
  title: string
  saga: PublicSagaSpec
  home: string
}) {
  const { t, i18n } = useTranslation('solo')
  const locale = normalizeLocale(i18n.language)
  const { data: auth } = useSession()
  const signedIn = Boolean(auth?.user)
  const [, navigate] = useLocation()

  const openings = useMemo(() => saga.worldBible.openings ?? [], [saga.worldBible.openings])
  const commands = useMemo(() => saga.worldBible.commands ?? [], [saga.worldBible.commands])

  const [hydrated, setHydrated] = useState(false)
  const [showRoutePicker, setShowRoutePicker] = useState(false)
  const [selectedStartNodeId, setSelectedStartNodeId] = useState(saga.eventGraph.startNodeId)
  const [session, setSession] = useState<SagaSessionState | null>(null)
  const [frames, setFrames] = useState<ResolvedSagaFrame[]>([])
  const [cursor, setCursor] = useState(0)
  const [choices, setChoices] = useState<SagaChoice[]>([])
  const [unlockedMedia, setUnlockedMedia] = useState<string[]>([])
  const [ending, setEnding] = useState<{ id: string; title: string; tone: string } | null>(null)

  const [mode, setMode] = useState<'drama' | 'novel'>('drama')
  const [uiHidden, setUiHidden] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [autoSpeedIdx, setAutoSpeedIdx] = useState(0)
  const [streaming, setStreaming] = useState(false)
  const [streamedCount, setStreamedCount] = useState(0)
  const [bannerMsg, setBannerMsg] = useState<string | null>(null)
  const [freeform, setFreeform] = useState('')
  const [forceInputOpen, setForceInputOpen] = useState(false)
  const [showCommands, setShowCommands] = useState(false)

  // Audio, Voice & Typography settings
  const [ttsEnabled, setTtsEnabled] = useState(false)
  const [voiceSpeed, setVoiceSpeed] = useState<number>(1)
  const [voiceStyle, setVoiceStyle] = useState<SagaTtsStyle>('natural')
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>('md')
  const [typeSpeed, setTypeSpeed] = useState<'instant' | 'fast' | 'normal'>('fast')
  const [revealedChars, setRevealedChars] = useState(9999)
  const [modelTier, setModelTier] = useState<SagaModelTier>('aurora')
  const [bgmVol, setBgmVol] = useState(0.45)
  const [sfxVol, setSfxVol] = useState(0.75)

  // Mid-frame video cutscene state
  const [cutsceneDismissedFrame, setCutsceneDismissedFrame] = useState<number | null>(null)

  const [openModal, setOpenModal] = useState<
    null | 'events' | 'media' | 'persona' | 'model' | 'clip' | 'signin' | 'coins'
  >(null)

  const coinWallet = useCoinWallet({
    enabled: signedIn,
    playerToken: null,
    apiBase: '',
    defaultCurrency: locale === 'th' ? 'thb' : 'usd',
  })

  const abortRef = useRef<AbortController | null>(null)
  const framesLenRef = useRef(0)
  framesLenRef.current = frames.length

  const autoSpeed = AUTO_SPEEDS[autoSpeedIdx] ?? 0
  const currentFrame = frames[cursor]
  const atLatestFrame = frames.length > 0 && cursor >= frames.length - 1
  const fullBeatText = currentFrame?.beat.text ?? ''
  const isRevealing = typeSpeed !== 'instant' && revealedChars < fullBeatText.length

  const showToast = useCallback((msg: string) => {
    setBannerMsg(msg)
    window.setTimeout(() => setBannerMsg((cur) => (cur === msg ? null : cur)), 3200)
  }, [])

  // Progressive Typewriter Effect on Drama Beat Change
  useEffect(() => {
    if (mode !== 'drama' || !currentFrame || typeSpeed === 'instant') {
      setRevealedChars(9999)
      return
    }
    const msPerChar = TYPEWRITER_CHAR_MS[typeSpeed]
    const total = currentFrame.beat.text.length
    setRevealedChars(0)
    const timer = window.setInterval(() => {
      setRevealedChars((n) => {
        if (n + 2 >= total) {
          window.clearInterval(timer)
          return total
        }
        return n + 2
      })
    }, msPerChar)
    return () => window.clearInterval(timer)
  }, [currentFrame, mode, typeSpeed])

  const runTurn = useCallback(
    async (
      action:
        | { kind: 'start'; persona?: SagaPersona; startNodeId?: string }
        | { kind: 'choice'; choiceId: string; label: string }
        | { kind: 'freeform'; text: string },
      overrides?: { memoryNote?: string; tier?: SagaModelTier },
    ) => {
      if (streaming) return
      if (!signedIn) {
        setOpenModal('signin')
        return
      }
      sagaAudio.unlock()
      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      setStreaming(true)
      setStreamedCount(0)
      setEnding(null)
      setChoices([])
      setForceInputOpen(false)
      setShowCommands(false)
      sagaAudio.stopVoice()

      // Instant 0ms player-action confirmation echo so player never thinks the UI froze
      if (action.kind === 'choice') {
        showToast(`› ${action.label.slice(0, 64)}`)
      } else if (action.kind === 'freeform') {
        showToast(`› ${action.text.slice(0, 64)}`)
      }

      const startIndexForTurn = framesLenRef.current
      let jumpedToFirstBeat = false
      let receivedBeats = 0

      const res = await streamSagaTurn(
        storyId,
        {
          locale,
          contentLocale: getAppLocale(),
          ...(session?.sessionId && action.kind !== 'start' && { sessionId: session.sessionId }),
          modelTier: overrides?.tier ?? modelTier,
          ttsEnabled,
          ...(overrides?.memoryNote !== undefined && { memoryNote: overrides.memoryNote }),
          action:
            action.kind === 'start'
              ? {
                  ...action,
                  startNodeId: action.startNodeId ?? selectedStartNodeId,
                }
              : action,
        },
        (ev) => {
          if (ev.t === 'meta') {
            setSession(ev.session)
            prewarmImages(ev.preloadUrls)
          } else if (ev.t === 'beat') {
            receivedBeats += 1
            setStreamedCount(receivedBeats)
            setFrames((prev) => [...prev, ev.frame])
            if (!jumpedToFirstBeat) {
              jumpedToFirstBeat = true
              setCursor(startIndexForTurn)
            }
            prewarmImages([
              ev.frame.media.backdropUrl,
              ev.frame.media.speakerUrl,
              ev.frame.media.speakerBlinkUrl,
              ev.frame.media.secondaryUrl,
              ev.frame.media.cgUrl,
            ])
          } else if (ev.t === 'turn_end') {
            setSession(ev.session)
            setChoices(ev.choices)
            if (ev.coinsCharged > 0) noteCoinsSpent()
            if (ev.ending) setEnding(ev.ending)
            if (ev.unlockedNode) {
              showToast(ev.unlockedNode.title)
            }
          } else if (ev.t === 'error') {
            showToast(ev.message)
          }
        },
        ctrl.signal,
      )

      setStreaming(false)
      if (res.status === 401) {
        setOpenModal('signin')
      } else if (res.status === 402) {
        setOpenModal('coins')
      }
    },
    [
      streaming,
      signedIn,
      storyId,
      locale,
      session?.sessionId,
      modelTier,
      ttsEnabled,
      selectedStartNodeId,
      showToast,
    ],
  )

  const runTurnRef = useRef(runTurn)
  runTurnRef.current = runTurn

  const startFromRoute = useCallback(
    (route: PublicSagaOpeningRoute) => {
      sagaAudio.unlock()
      setSelectedStartNodeId(route.startNodeId)
      setShowRoutePicker(false)
      if (route.scriptedFrames && route.scriptedFrames.length > 0) {
        // Hook-First $0 Scripted Opening (plays instantaneously even before Sign-In!)
        setFrames(route.scriptedFrames)
        setCursor(0)
        setChoices(route.openingChoices ?? [])
        prewarmImages(
          route.scriptedFrames
            .slice(0, 4)
            .flatMap((f) => [
              f.media.backdropUrl,
              f.media.speakerUrl,
              f.media.speakerBlinkUrl,
              f.media.cgUrl,
            ]),
        )
        return
      }
      if (!signedIn) {
        setOpenModal('signin')
        return
      }
      void runTurnRef.current({ kind: 'start', startNodeId: route.startNodeId })
    },
    [signedIn],
  )

  // Initial session hydration or Route Picker presentation
  useEffect(() => {
    let active = true
    fetchSagaSession(storyId)
      .then((loaded) => {
        if (!active) return
        if (loaded.session && loaded.frames.length > 0) {
          setSession(loaded.session)
          setFrames(loaded.frames)
          setCursor(loaded.frames.length - 1)
          setChoices(loaded.lastChoices)
          setModelTier(loaded.session.modelTier)
          setUnlockedMedia(loaded.unlockedMedia.map((u) => u.assetId))
          setShowRoutePicker(false)
        } else if (openings.length > 0) {
          setShowRoutePicker(true)
        } else if (signedIn) {
          void runTurnRef.current({ kind: 'start' })
        } else {
          setOpenModal('signin')
        }
        setHydrated(true)
      })
      .catch(() => {
        if (!active) return
        if (openings.length > 0) setShowRoutePicker(true)
        setHydrated(true)
      })
    return () => {
      active = false
      abortRef.current?.abort()
      sagaAudio.stop()
    }
  }, [storyId, openings.length, signedIn])

  // Sync orchestral BGM + Foley SFX + 3-frame GPU prewarm + 100% Neural TTS playback
  useEffect(() => {
    if (!currentFrame || showRoutePicker) return
    if (currentFrame.beat.bgmMood) sagaAudio.setMood(currentFrame.beat.bgmMood)
    if (currentFrame.beat.sfx) sagaAudio.playSfx(currentFrame.beat.sfx)
    const upcoming = frames.slice(cursor + 1, cursor + 4)
    prewarmImages(
      upcoming.flatMap((f) => [
        f.media.backdropUrl,
        f.media.speakerUrl,
        f.media.secondaryUrl,
        f.media.cgUrl,
      ]),
    )

    if (!ttsEnabled || mode !== 'drama' || !signedIn) {
      sagaAudio.stopVoice()
      return
    }
    let cancelled = false
    if (currentFrame.beat.kind === 'dialogue') {
      void fetchSagaTtsUrl(storyId, {
        text: currentFrame.beat.text,
        speaker: currentFrame.beat.speaker,
        expression: currentFrame.beat.expression,
        speed: voiceSpeed,
        style: voiceStyle,
        locale,
      }).then((url) => {
        if (!cancelled) sagaAudio.playVoice(url, voiceSpeed)
      })
    } else {
      sagaAudio.stopVoice()
    }
    const nextDialogue = upcoming.find((f) => f.beat.kind === 'dialogue')
    if (nextDialogue) {
      void fetchSagaTtsUrl(storyId, {
        text: nextDialogue.beat.text,
        speaker: nextDialogue.beat.speaker,
        expression: nextDialogue.beat.expression,
        speed: voiceSpeed,
        style: voiceStyle,
        locale,
      })
    }
    return () => {
      cancelled = true
    }
  }, [
    currentFrame,
    cursor,
    frames,
    ttsEnabled,
    voiceSpeed,
    voiceStyle,
    mode,
    storyId,
    locale,
    showRoutePicker,
    signedIn,
  ])

  // Auto-play frame advancement
  useEffect(() => {
    if (autoSpeed <= 0 || mode !== 'drama' || !currentFrame || atLatestFrame) return
    if (currentFrame.media.videoUrl && cutsceneDismissedFrame !== currentFrame.frameIndex) return
    const baseMs = Math.max(2000, Math.min(5000, currentFrame.beat.text.length * 44))
    const timer = window.setTimeout(() => {
      setCursor((c) => Math.min(frames.length - 1, c + 1))
    }, baseMs / autoSpeed)
    return () => window.clearTimeout(timer)
  }, [autoSpeed, mode, currentFrame, atLatestFrame, frames.length, cutsceneDismissedFrame])

  const advanceFrame = () => {
    sagaAudio.unlock()
    if (uiHidden) {
      setUiHidden(false)
      return
    }
    if (isRevealing) {
      setRevealedChars(fullBeatText.length)
      return
    }
    if (cursor < frames.length - 1) setCursor((c) => c + 1)
  }

  const handleFork = async () => {
    if (!session || !currentFrame) return
    const forked = await forkSagaSession(storyId, session.sessionId, currentFrame.frameIndex)
    if (!forked) {
      setOpenModal('signin')
      return
    }
    setSession(forked.session)
    setFrames(forked.frames)
    setCursor(Math.max(0, forked.frames.length - 1))
    setEnding(null)
    setDrawerOpen(false)
    showToast(t('saga.forkDone', { frame: currentFrame.frameIndex }))
  }

  const submitFreeform = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = freeform.trim()
    if (!clean || streaming) return
    setFreeform('')
    void runTurn({ kind: 'freeform', text: clean })
  }

  // Route Picker Overlay ("อยากเริ่มจากบทไหนดี?")
  if (showRoutePicker && openings.length > 0) {
    return <RoutePickerOverlay title={title} routes={openings} onPickRoute={startFromRoute} />
  }

  const timeTint = TIME_TINT[currentFrame?.beat.timeOfDay ?? 'sunset']
  const hasSecondary = Boolean(currentFrame?.media.secondaryUrl)
  const isCgFrame = Boolean(currentFrame?.media.cgUrl)
  const activeCutsceneUrl =
    currentFrame?.media.videoUrl && cutsceneDismissedFrame !== currentFrame.frameIndex
      ? currentFrame.media.videoUrl
      : null
  const cameraMove: SagaCameraMove = currentFrame?.beat.camera ?? 'normal'
  const cameraClass = CAMERA_CLASS[cameraMove] ?? 'saga-cam-normal'
  const isFlashBeat = cameraMove === 'flash'
  const isCloseUp = cameraMove === 'close_up' || cameraMove === 'push_in_dramatic'
  const activeMood = currentFrame?.beat.bgmMood ?? 'academy'
  const showRainLayer =
    activeMood === 'midnight' || activeMood === 'cozy-cafe' || activeMood === 'cyber-synth'
  const showFloatingMotes =
    activeMood === 'romance' ||
    activeMood === 'gothic-waltz' ||
    activeMood === 'palace-flute' ||
    activeMood === 'academy'
  const displayedText = isRevealing ? fullBeatText.slice(0, revealedChars) : fullBeatText

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-ink text-cream select-none">
      {/* LAYER 1: Responsive Full-Bleed Backdrop + GPU Cinema Camera Choreography + Rack Focus DOF */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {currentFrame?.media.backdropUrl && (
          <img
            key={`bg-${currentFrame.frameIndex}-${cameraMove}`}
            src={currentFrame.media.backdropUrl}
            alt=""
            className={`size-full object-cover object-center transition-[filter] duration-500 will-change-transform ${cameraClass} ${
              isCloseUp && !isCgFrame ? 'blur-[2px] brightness-85' : ''
            }`}
          />
        )}
        <div
          className={`absolute inset-0 bg-gradient-to-b ${timeTint} transition-colors duration-700`}
        />
        {mode === 'drama' && showRainLayer && (
          <div
            aria-hidden="true"
            className="saga-ambient-rain pointer-events-none absolute inset-0 opacity-20 motion-reduce:hidden"
            style={{
              backgroundImage:
                'repeating-linear-gradient(104deg, transparent 0 36px, var(--color-cream-dim) 36px 37px)',
            }}
          />
        )}
        {mode === 'drama' && showFloatingMotes && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden"
          >
            {ATMOSPHERE_DOTS.map((dot) => (
              <span
                key={dot.id}
                style={{
                  left: dot.left,
                  bottom: '-6%',
                  animationDelay: dot.delay,
                  animationDuration: dot.dur,
                }}
                className={`saga-ambient-float absolute size-1.5 rounded-full blur-[0.5px] ${
                  activeMood === 'romance'
                    ? 'bg-drama/60'
                    : activeMood === 'gothic-waltz'
                      ? 'bg-onair/55'
                      : 'bg-marquee/55'
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {/* LAYER 2: Living 2-Character Focus/Dim Compositor with Real Eye-Blink */}
      {mode === 'drama' && !isCgFrame && !activeCutsceneUrl && currentFrame && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <AnimatePresence mode="popLayout">
            {currentFrame.media.secondaryUrl && (
              <LivingCharacterSprite
                key={`sec-${currentFrame.beat.secondary ?? 'secondary'}`}
                src={currentFrame.media.secondaryUrl}
                blinkSrc={currentFrame.media.secondaryBlinkUrl}
                alt={currentFrame.beat.secondary ?? ''}
                focused={false}
                side="right"
                closeUp={false}
                expression={currentFrame.beat.secondaryExpression}
              />
            )}
            {currentFrame.media.speakerUrl && (
              <LivingCharacterSprite
                key={`spk-${currentFrame.beat.speaker ?? 'speaker'}`}
                src={currentFrame.media.speakerUrl}
                blinkSrc={currentFrame.media.speakerBlinkUrl}
                alt={currentFrame.beat.speakerName ?? currentFrame.beat.speaker ?? ''}
                focused={true}
                side={hasSecondary ? 'left' : 'center'}
                closeUp={isCloseUp}
                expression={currentFrame.beat.expression}
              />
            )}
          </AnimatePresence>
        </div>
      )}

      {/* LAYER 3: Full-Impact Action Event CG */}
      {mode === 'drama' && isCgFrame && !activeCutsceneUrl && currentFrame?.media.cgUrl && (
        <motion.div
          key={`cg-${currentFrame.frameIndex}`}
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.32 }}
          className={`pointer-events-none absolute inset-0 z-20 flex items-center justify-center overflow-hidden ${cameraClass}`}
        >
          {currentFrame.media.cgLayout === 'ambient-blur' ? (
            <>
              <img
                src={currentFrame.media.cgUrl}
                alt=""
                className="absolute inset-0 size-full scale-110 object-cover opacity-55 blur-2xl brightness-50"
              />
              <img
                src={currentFrame.media.cgUrl}
                alt=""
                className="relative z-10 max-h-[78dvh] w-full max-w-5xl object-contain shadow-2xl"
              />
            </>
          ) : (
            <img
              src={currentFrame.media.cgUrl}
              alt=""
              style={{
                objectPosition: `${currentFrame.media.focalX ?? 50}% ${currentFrame.media.focalY ?? 45}%`,
              }}
              className="size-full object-cover"
            />
          )}
          <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-ink via-ink/60 to-transparent" />
        </motion.div>
      )}

      {/* LAYER 3b: Mid-Scene Cinema Video Cutscene (Fullscreen + Skip) */}
      {mode === 'drama' && activeCutsceneUrl && currentFrame && (
        <div className="absolute inset-0 z-25 flex items-center justify-center bg-ink">
          <video
            key={`vid-${currentFrame.frameIndex}`}
            src={activeCutsceneUrl}
            autoPlay
            playsInline
            muted={bgmVol <= 0.01}
            onEnded={() => {
              setCutsceneDismissedFrame(currentFrame.frameIndex)
              if (cursor < frames.length - 1) setCursor((c) => c + 1)
            }}
            className="size-full object-cover"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-ink via-ink/55 to-transparent" />
          <button
            type="button"
            onClick={() => {
              setCutsceneDismissedFrame(currentFrame.frameIndex)
              if (cursor < frames.length - 1) setCursor((c) => c + 1)
            }}
            className="absolute top-20 right-4 z-30 cursor-pointer rounded-pill border border-cream/30 bg-ink/80 px-4 py-1.5 font-display text-caption font-bold text-cream backdrop-blur-md hover:border-marquee hover:text-marquee"
          >
            {t('saga.skipCutscene')} ›
          </button>
        </div>
      )}

      {/* ONE-SHOT WHITE IMPACT FLASH OVERLAY (220ms) */}
      {mode === 'drama' && isFlashBeat && currentFrame && (
        <div
          key={`flash-${currentFrame.frameIndex}`}
          aria-hidden="true"
          className="saga-cam-flash pointer-events-none absolute inset-0 z-25 bg-paper"
        />
      )}

      {/* MINIMAL TOP HUD (ONLY 4 Right Buttons: Novel/Drama, Auto, Hide UI, Menu Drawer) */}
      {!uiHidden && (
        <header className="relative z-30 flex items-center justify-between gap-2 bg-gradient-to-b from-ink/85 via-ink/45 to-transparent px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href={home}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-pill border border-cream/20 bg-ink/75 text-cream backdrop-blur-md hover:border-marquee"
            >
              <IconX size={15} />
            </Link>
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-display text-caption font-black text-cream sm:max-w-xs">
                {keepThaiWords(title)}
              </span>
              {session &&
                (() => {
                  const pres = saga.presentation
                  const prog = pres?.progressionMode ?? 'none'
                  const parts: string[] = []
                  if (prog === 'rank') {
                    parts.push(t('saga.rankLabel', { rank: session.rankLabel }))
                  } else if (prog === 'countdown' && pres?.countdownStart) {
                    const left = Math.max(1, pres.countdownStart - (session.dayNumber - 1))
                    const lbl =
                      locale === 'th'
                        ? (pres.countdownLabelTh ?? pres.countdownLabelEn ?? '')
                        : (pres.countdownLabelEn ?? pres.countdownLabelTh ?? '')
                    parts.push(`${lbl} ${left}/${pres.countdownStart}`.trim())
                  }
                  parts.push(t('saga.dayLabel', { day: session.dayNumber }))
                  if (pres?.showClock !== false) {
                    parts.push(formatClock(session.worldClockMin))
                  }
                  return (
                    <span className="font-mono text-micro text-marquee tabular-nums">
                      {parts.join(' · ')}
                    </span>
                  )
                })()}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMode((m) => (m === 'drama' ? 'novel' : 'drama'))}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill border border-cream/20 bg-ink/75 px-3 py-1.5 font-display text-micro font-bold text-cream backdrop-blur-md hover:border-marquee"
            >
              <IconBook size={14} />
              <span>{mode === 'drama' ? t('saga.novelMode') : t('saga.dramaMode')}</span>
            </button>
            <button
              type="button"
              onClick={() => setAutoSpeedIdx((i) => (i + 1) % AUTO_SPEEDS.length)}
              className={`cursor-pointer rounded-pill border px-2.5 py-1.5 font-display text-micro font-bold backdrop-blur-md ${
                autoSpeed > 0
                  ? 'border-marquee bg-marquee text-ink'
                  : 'border-cream/20 bg-ink/75 text-cream hover:border-marquee'
              }`}
            >
              {autoSpeed > 0 ? `×${autoSpeed}` : t('saga.autoPlay')}
            </button>
            <button
              type="button"
              onClick={() => setUiHidden(true)}
              title={t('saga.hideUi')}
              aria-label={t('saga.hideUi')}
              className="inline-flex size-9 cursor-pointer items-center justify-center rounded-pill border border-cream/20 bg-ink/75 text-cream backdrop-blur-md hover:border-marquee"
            >
              <IconEyeOff size={15} />
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              title={t('saga.menuButton')}
              aria-label={t('saga.menuButton')}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-pill border border-marquee/50 bg-ink/80 px-3 font-display text-micro font-black text-marquee backdrop-blur-md hover:bg-marquee hover:text-ink"
            >
              <IconMenu size={15} />
              <span className="hidden sm:inline">{t('saga.menuButton')}</span>
            </button>
          </div>
        </header>
      )}

      {/* LIVE STREAMING PROGRESS PILL OR TOAST BANNER */}
      {!uiHidden && (streaming || bannerMsg) && (
        <div className="pointer-events-none relative z-40 mx-auto mt-1 flex items-center gap-2 rounded-pill border border-marquee/60 bg-ink/90 px-4 py-1.5 font-display text-caption font-bold text-marquee shadow-float backdrop-blur-md">
          {streaming && <span className="size-2 animate-pulse rounded-pill bg-marquee" />}
          <span>
            {streaming
              ? streamedCount > 0
                ? `${t('saga.streamingProgress', { count: streamedCount })} · ${t('saga.streamingCanTap')}`
                : t('saga.streamingFirst')
              : bannerMsg}
          </span>
        </div>
      )}

      {/* MAIN CONTENT: TRUE BOOK NOVEL READER vs CINEMA DRAMA STAGE */}
      {mode === 'novel' ? (
        <NovelReader
          saga={saga}
          frames={frames}
          choices={choices}
          streaming={streaming}
          protagonistName={
            session?.persona.name ??
            saga.worldBible.personaConfig?.defaultName ??
            t('saga.defaultPersona')
          }
          onSelectChoice={(ch) =>
            void runTurn({ kind: 'choice', choiceId: ch.id, label: ch.label })
          }
        />
      ) : (
        <main className="relative z-30 flex flex-1 flex-col justify-end">
          <button
            type="button"
            aria-label={t('saga.tapToContinue')}
            onClick={advanceFrame}
            className="absolute inset-0 z-0 cursor-pointer"
          />

          {/* Floating Translucent Choices */}
          {!uiHidden && atLatestFrame && !streaming && choices.length > 0 && !ending && (
            <div className="relative z-10 mx-auto mb-3 flex w-full max-w-xl flex-col gap-2 px-4">
              {choices.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => void runTurn({ kind: 'choice', choiceId: ch.id, label: ch.label })}
                  className="w-full cursor-pointer rounded-2xl border border-cream/25 bg-ink/78 px-4 py-3 text-left font-display text-small font-bold text-cream backdrop-blur-md transition-all hover:border-marquee hover:bg-ink/92 active:scale-[0.99]"
                >
                  {keepThaiWords(ch.label)}
                </button>
              ))}
            </div>
          )}

          {/* Ending Card Overlay */}
          {!uiHidden && atLatestFrame && ending && (
            <div className="relative z-10 mx-auto mb-4 flex w-full max-w-lg flex-col items-center gap-3 rounded-card border-2 border-marquee bg-ink/90 p-5 text-center backdrop-blur-md">
              <span className="font-display text-caption font-black text-marquee uppercase">
                {t('saga.endingReached')}
              </span>
              <h2 className="font-display text-heading font-black text-cream">{ending.title}</h2>
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" size="sm" onClick={() => void handleFork()}>
                  {t('saga.forkToReplay')}
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setOpenModal('events')}>
                  {t('saga.events')}
                </Button>
              </div>
            </div>
          )}

          {/* CINEMA DRAMA SCRIM */}
          {!uiHidden && (
            <div className="pointer-events-none relative z-10 bg-gradient-to-t from-ink via-ink/88 to-transparent px-4 pt-18 pb-[max(0.85rem,env(safe-area-inset-bottom))] sm:px-6">
              <div className="pointer-events-auto mx-auto flex w-full max-w-2xl flex-col gap-2">
                <AnimatePresence mode="wait">
                  {currentFrame?.beat.kind === 'dialogue' ? (
                    (() => {
                      const speakerKey = (currentFrame.beat.speaker ?? '').toLowerCase()
                      const accent = speakerAccentFor(speakerKey, saga)
                      const speakerLabel =
                        currentFrame.beat.speaker === 'player'
                          ? (session?.persona.name ?? t('saga.defaultPersona'))
                          : (currentFrame.beat.speakerName ?? currentFrame.beat.speaker)
                      return (
                        <motion.div
                          key={currentFrame.frameIndex}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.16 }}
                          className={`flex flex-col gap-2 rounded-2xl border border-cream/15 border-l-4 ${accent.border} bg-ink/78 px-4 py-3.5 shadow-float backdrop-blur-md sm:px-5 sm:py-4`}
                        >
                          <span
                            className={`inline-flex w-fit items-center rounded-pill border px-3 py-0.5 font-display text-caption font-black tracking-wide ${accent.badge}`}
                          >
                            {speakerLabel}
                          </span>
                          <p
                            className={`font-novel font-semibold text-paper saga-dialogue-shadow ${FONT_SIZE_CLASS[fontSize]}`}
                          >
                            “{keepThaiWords(displayedText.replace(/^[“"]|[”"]$/g, ''))}”
                          </p>
                        </motion.div>
                      )
                    })()
                  ) : currentFrame?.beat.kind === 'thought' ? (
                    <motion.div
                      key={currentFrame.frameIndex}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.16 }}
                      className="flex flex-col gap-1 px-1"
                    >
                      <span className="font-display text-micro font-bold tracking-wider text-cream-dim/80 uppercase">
                        {t('saga.thoughtTag')}
                      </span>
                      <p
                        className={`font-novel text-cream-dim italic saga-text-shadow ${FONT_SIZE_CLASS[fontSize]}`}
                      >
                        ( {keepThaiWords(displayedText)} )
                      </p>
                    </motion.div>
                  ) : (
                    <motion.p
                      key={currentFrame?.frameIndex ?? 'loading'}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.16 }}
                      className={`min-h-14 px-1 font-novel font-normal text-cream-warm saga-text-shadow ${FONT_SIZE_CLASS[fontSize]}`}
                    >
                      {currentFrame
                        ? keepThaiWords(displayedText)
                        : hydrated
                          ? t('saga.thinkingDirector')
                          : ''}
                    </motion.p>
                  )}
                </AnimatePresence>

                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-micro text-cream-dim">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={cursor <= 0}
                      onClick={(e) => {
                        e.stopPropagation()
                        setCursor((c) => Math.max(0, c - 1))
                      }}
                      className="cursor-pointer rounded-pill border border-cream/15 px-2.5 py-1 hover:border-cream disabled:opacity-35"
                    >
                      ← {t('saga.backFrame')}
                    </button>
                    <span className="font-mono tabular-nums">
                      {t('saga.frameCounter', {
                        now: cursor + 1,
                        total: Math.max(1, frames.length),
                      })}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {!atLatestFrame && !forceInputOpen && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setForceInputOpen(true)
                        }}
                        className="cursor-pointer rounded-pill border border-cream/15 px-2.5 py-1 hover:border-marquee hover:text-marquee"
                      >
                        {t('saga.writeNow')}
                      </button>
                    )}
                    {!atLatestFrame && (
                      <span className="animate-pulse font-bold text-marquee">
                        {t('saga.tapToContinue')} ›
                      </span>
                    )}
                    <span className="pointer-events-none ml-1 font-mono text-micro tracking-[0.22em] text-cream/15 uppercase select-none">
                      EXCUSE PODIUM
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      )}

      {/* CONTEXTUAL FREEFORM INPUT + SLASH COMMANDS BAR */}
      {!uiHidden && (mode === 'novel' || atLatestFrame || forceInputOpen) && (
        <motion.form
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          onSubmit={submitFreeform}
          className="relative z-30 border-t border-cream/10 bg-ink/95 px-3 pt-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-6"
        >
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
            {showCommands && commands.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]">
                {commands.map((cmd) => (
                  <button
                    key={cmd.command}
                    type="button"
                    title={cmd.description}
                    onClick={() => {
                      setShowCommands(false)
                      void runTurn({ kind: 'freeform', text: cmd.command })
                    }}
                    className="shrink-0 cursor-pointer rounded-pill border border-marquee/40 bg-ink-soft px-3 py-1 font-display text-micro font-bold text-marquee hover:bg-marquee hover:text-ink"
                  >
                    {cmd.command} · {cmd.label}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              {commands.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowCommands((v) => !v)}
                  className={`min-h-11 shrink-0 cursor-pointer rounded-pill border px-3 font-mono text-caption font-bold transition-colors ${
                    showCommands
                      ? 'border-marquee bg-marquee text-ink'
                      : 'border-cream/20 bg-ink-soft text-marquee hover:border-marquee'
                  }`}
                >
                  {t('saga.commandsLabel')}
                </button>
              )}
              <input
                value={freeform}
                onChange={(e) => setFreeform(e.target.value)}
                disabled={streaming}
                maxLength={600}
                placeholder={streaming ? t('saga.thinkingDirector') : t('saga.freeformPlaceholder')}
                className="min-h-11 min-w-0 flex-1 rounded-pill border border-cream/20 bg-ink-soft px-4 font-novel text-small text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none disabled:opacity-60"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={streaming || !freeform.trim()}
                className="min-h-11 shrink-0 rounded-pill px-5"
              >
                {t('saga.sendAction')}
              </Button>
            </div>
          </div>
        </motion.form>
      )}

      {/* SLIDE-OVER RIGHT DRAWER (☰ เมนู: Story Tools, AI Brand Tier, Neural Voice Speed & Style, Audio & Typography) */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.button
              type="button"
              aria-label={t('common.close', { ns: 'common' })}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
              className="absolute inset-0 bg-ink/70 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="relative z-10 flex h-full w-80 max-w-[90vw] flex-col gap-4 overflow-y-auto border-l border-cream/15 bg-ink-soft p-5 shadow-2xl [scrollbar-width:thin]"
            >
              <div className="flex items-center justify-between border-b border-cream/10 pb-3">
                <strong className="font-display text-lead font-black text-cream">
                  {t('saga.drawerTitle')}
                </strong>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="flex size-8 cursor-pointer items-center justify-center rounded-pill border border-cream/15 text-cream-dim hover:border-marquee hover:text-cream"
                >
                  <IconX size={15} />
                </button>
              </div>

              {/* Story Quick Actions */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false)
                    setOpenModal('events')
                  }}
                  className="cursor-pointer rounded-xl border border-cream/15 bg-ink px-3 py-2.5 text-left font-display text-caption font-bold text-cream hover:border-marquee"
                >
                  {t('saga.events')}
                  <span className="mt-0.5 block font-mono text-micro text-marquee tabular-nums">
                    {session?.unlockedNodes.length ?? 0}/{saga.eventGraph.nodes.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false)
                    setOpenModal('media')
                  }}
                  className="cursor-pointer rounded-xl border border-cream/15 bg-ink px-3 py-2.5 text-left font-display text-caption font-bold text-cream hover:border-marquee"
                >
                  {t('saga.media')}
                  <span className="mt-0.5 block font-mono text-micro text-marquee tabular-nums">
                    {unlockedMedia.length}/{saga.totalMediaCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false)
                    setOpenModal('model')
                  }}
                  className="cursor-pointer rounded-xl border border-marquee/40 bg-ink px-3 py-2.5 text-left font-display text-caption font-bold text-cream hover:border-marquee"
                >
                  {t('saga.model')}
                  <span className="mt-0.5 block font-display text-micro font-black text-marquee">
                    {SAGA_MODEL_DISPLAY[modelTier].name}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={!session}
                  onClick={() => {
                    setDrawerOpen(false)
                    setOpenModal('persona')
                  }}
                  className="cursor-pointer rounded-xl border border-cream/15 bg-ink px-3 py-2.5 text-left font-display text-caption font-bold text-cream hover:border-marquee disabled:opacity-40"
                >
                  {t('saga.persona')}
                  <span className="mt-0.5 block truncate text-micro text-cream-dim">
                    {session?.persona.name ??
                      saga.worldBible.personaConfig?.defaultName ??
                      t('saga.defaultPersona')}
                  </span>
                </button>
              </div>

              {/* Story-specific HUD Meters */}
              {saga.presentation?.hudMeters && saga.presentation.hudMeters.length > 0 && (
                <section className="flex flex-col gap-2 rounded-xl border border-marquee/25 bg-ink/70 p-3.5">
                  <div className="flex flex-col gap-2">
                    {saga.presentation.hudMeters.map((m) => {
                      const liveVal = session?.hudMeters?.[m.id] ?? m.value
                      const pct = Math.max(4, Math.min(100, Math.round((liveVal / m.max) * 100)))
                      const tone = ACCENT_TONE_CLASS[m.tone]
                      return (
                        <div key={m.id} className="flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-2 text-micro">
                            <span className="font-display font-bold text-cream">
                              {locale === 'th' ? m.labelTh : m.labelEn}
                            </span>
                            <span className="font-mono text-cream-dim tabular-nums">
                              {liveVal}/{m.max}
                              {m.unit ? ` ${m.unit}` : ''}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-cream/10">
                            <div
                              className={`h-full rounded-full transition-[width] duration-500 ${tone.bar}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              {/* Character Bond / Romance Affinity Section */}
              {saga.presentation?.relationshipMode !== 'none' &&
                Object.keys(saga.castVoices).length > 0 && (
                  <section className="flex flex-col gap-2 rounded-xl border border-drama/30 bg-ink/70 p-3.5">
                    <span className="font-display text-caption font-black text-cream">
                      {t('saga.characterBonds')}
                    </span>
                    <div className="flex flex-col gap-2">
                      {Object.values(saga.castVoices)
                        .slice(0, 6)
                        .map((cast) => {
                          const score = Math.max(
                            0,
                            Math.min(100, session?.affinities[cast.id] ?? 0),
                          )
                          const tier = affinityTierFor(score)
                          return (
                            <div key={cast.id} className="flex flex-col gap-1">
                              <div className="flex items-center justify-between gap-2 text-micro">
                                <span className="truncate font-display font-bold text-cream">
                                  {cast.name}
                                </span>
                                <span className="shrink-0 font-mono text-drama tabular-nums">
                                  {t(`saga.affinityTiers.${tier.id}`, {
                                    defaultValue: locale === 'th' ? tier.labelTh : tier.labelEn,
                                  })}{' '}
                                  · {score}
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-cream/10">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-drama to-marquee transition-[width] duration-500"
                                  style={{ width: `${Math.max(4, score)}%` }}
                                />
                              </div>
                            </div>
                          )
                        })}
                    </div>
                  </section>
                )}

              {/* Neural Voice Acting Section (Speed + Style) */}
              <section className="flex flex-col gap-3 rounded-xl border border-cream/10 bg-ink/70 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-caption font-black text-cream">
                    {ttsEnabled ? t('saga.voiceOn') : t('saga.voiceOff')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      sagaAudio.unlock()
                      setTtsEnabled((v) => {
                        const next = !v
                        if (!next) sagaAudio.stopVoice()
                        return next
                      })
                    }}
                    className={`cursor-pointer rounded-pill border px-3 py-1 font-display text-micro font-black ${
                      ttsEnabled
                        ? 'border-saved bg-saved text-ink'
                        : 'border-cream/20 bg-ink-soft text-cream-dim'
                    }`}
                  >
                    {ttsEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                <p className="text-micro text-cream-dim">{t('saga.voiceToggleHint')}</p>

                <div className="flex flex-col gap-1.5">
                  <span className="text-micro font-bold text-cream-dim">
                    {t('saga.voiceSpeed')}
                  </span>
                  <div className="grid grid-cols-4 gap-1">
                    {VOICE_SPEEDS.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => {
                          setVoiceSpeed(sp)
                          sagaAudio.setVoiceSpeed(sp)
                        }}
                        className={`cursor-pointer rounded-lg border py-1 font-mono text-micro font-bold ${
                          voiceSpeed === sp
                            ? 'border-marquee bg-marquee text-ink'
                            : 'border-cream/15 bg-ink text-cream-dim hover:text-cream'
                        }`}
                      >
                        {sp}×
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-micro font-bold text-cream-dim">
                    {t('saga.voiceStyle')}
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SAGA_TTS_STYLES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setVoiceStyle(st)}
                        className={`cursor-pointer rounded-lg border px-2 py-1.5 font-display text-micro font-bold ${
                          voiceStyle === st
                            ? 'border-marquee bg-marquee text-ink'
                            : 'border-cream/15 bg-ink text-cream-dim hover:text-cream'
                        }`}
                      >
                        {t(`saga.voiceStyles.${st}`)}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Orchestral Audio Sliders */}
              <section className="flex flex-col gap-2.5 rounded-xl border border-cream/10 bg-ink/70 p-3.5">
                <label className="flex flex-col gap-1 text-micro font-bold text-cream-dim">
                  <span>{t('saga.bgmVolume')}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={bgmVol}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      setBgmVol(v)
                      sagaAudio.setVolumes(v, sfxVol)
                    }}
                  />
                </label>
                <label className="flex flex-col gap-1 text-micro font-bold text-cream-dim">
                  <span>{t('saga.sfxVolume')}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={sfxVol}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      setSfxVol(v)
                      sagaAudio.setVolumes(bgmVol, v)
                    }}
                  />
                </label>
              </section>

              {/* Text Size & Typewriter Speed */}
              <section className="flex flex-col gap-2.5 rounded-xl border border-cream/10 bg-ink/70 p-3.5">
                <div className="flex items-center justify-between text-micro font-bold text-cream-dim">
                  <span>{t('saga.fontSize')}</span>
                  <div className="flex gap-1">
                    {(['sm', 'md', 'lg'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setFontSize(sz)}
                        className={`cursor-pointer rounded-md border px-2 py-0.5 font-mono uppercase ${
                          fontSize === sz
                            ? 'border-marquee bg-marquee text-ink'
                            : 'border-cream/15 bg-ink text-cream-dim'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between text-micro font-bold text-cream-dim">
                  <span>{t('saga.typewriterSpeed')}</span>
                  <div className="flex gap-1">
                    {(['instant', 'fast', 'normal'] as const).map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => setTypeSpeed(sp)}
                        className={`cursor-pointer rounded-md border px-2 py-0.5 font-display ${
                          typeSpeed === sp
                            ? 'border-marquee bg-marquee text-ink'
                            : 'border-cream/15 bg-ink text-cream-dim'
                        }`}
                      >
                        {sp === 'instant'
                          ? t('saga.typewriterInstant')
                          : sp === 'fast'
                            ? t('saga.typewriterFast')
                            : t('saga.typewriterNormal')}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Timeline Fork & Visual Clip Studio */}
              <div className="mt-auto flex flex-col gap-2 pt-2">
                {session && frames.length >= 2 && (
                  <Button variant="secondary" size="sm" onClick={() => void handleFork()}>
                    {t('saga.fork')}
                  </Button>
                )}
                {session && signedIn && frames.length >= 4 && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setDrawerOpen(false)
                      setOpenModal('clip')
                    }}
                  >
                    {t('saga.makeClip')}
                  </Button>
                )}
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* MODALS */}
      {openModal === 'events' && (
        <EventGraphModal
          saga={saga}
          unlockedNodes={session?.unlockedNodes ?? []}
          currentNodeId={session?.currentNodeId ?? saga.eventGraph.startNodeId}
          onClose={() => setOpenModal(null)}
        />
      )}
      {openModal === 'media' && (
        <MediaGalleryModal
          saga={saga}
          unlockedAssetIds={unlockedMedia}
          onClose={() => setOpenModal(null)}
        />
      )}
      {openModal === 'persona' && session && (
        <PersonaModal
          initialPersona={session.persona}
          initialMemoryNote={session.memoryNote}
          onSave={(persona, memoryNote) => {
            setSession({ ...session, persona, memoryNote })
            setOpenModal(null)
          }}
          onClose={() => setOpenModal(null)}
        />
      )}
      {openModal === 'model' && (
        <ModelTierModal
          currentTier={modelTier}
          onSelect={(tier) => setModelTier(tier)}
          onClose={() => setOpenModal(null)}
        />
      )}
      {openModal === 'clip' && session && (
        <MakeClipModal
          sessionId={session.sessionId}
          frames={frames}
          currentFrameIndex={currentFrame?.frameIndex ?? frames.length}
          onPublished={() => showToast(t('saga.clipPublished'))}
          onClose={() => setOpenModal(null)}
        />
      )}
      {openModal === 'signin' && (
        <SignInToContinueModal
          onSignIn={() => navigate(loginPath(`/stories/${storyId}/play`))}
          onClose={() => setOpenModal(null)}
        />
      )}
      {openModal === 'coins' && (
        <OutOfCoinsModal
          canClaimDaily={Boolean(coinWallet.wallet?.canClaimDaily)}
          isClaimingDaily={coinWallet.isClaimingDaily}
          currentTier={modelTier}
          onOpenShop={() => {
            setOpenModal(null)
            coinWallet.openCoinShop()
          }}
          onClaimDaily={() => {
            void coinWallet.claimDailyCheckin().then(() => {
              setOpenModal(null)
              showToast(t('pages.explore.checkinClaimed', { ns: 'common' }))
            })
          }}
          onSwitchFast={() => {
            setModelTier('spark')
            setOpenModal(null)
          }}
          onClose={() => setOpenModal(null)}
        />
      )}

      {/* Reused Official CoinShopModal for seamless in-stage top-up */}
      <CoinShopModal
        open={coinWallet.coinShopOpen}
        wallet={coinWallet.wallet}
        unauthorized={coinWallet.walletUnauthorized}
        onSignIn={() => navigate(loginPath(`/stories/${storyId}/play`))}
        catalog={coinWallet.catalog}
        currency={coinWallet.currency}
        onCurrencyChange={coinWallet.setCurrency}
        isClaimingDaily={coinWallet.isClaimingDaily}
        isClaimingPassDaily={coinWallet.isClaimingPassDaily}
        onClaimDaily={() => void coinWallet.claimDailyCheckin()}
        onClaimPassDaily={() => void coinWallet.claimPassDaily()}
        liveTalkEnabled={true}
        checkoutPackId={coinWallet.checkoutPackId}
        errorCode={coinWallet.billingError}
        onBuy={(packId) => void coinWallet.startCheckout(packId, coinWallet.currency)}
        onClose={coinWallet.closeCoinShop}
      />
    </div>
  )
}
