import {
  type ResolvedSagaFrame,
  SAGA_MODEL_DISPLAY,
  type SagaChoice,
  type SagaModelTier,
  type SagaPersona,
  type SagaSessionState,
  type SagaTimeOfDay,
} from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { useSession } from '../../lib/auth-client.ts'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { IconX } from '../../ui/ExploreIcons.tsx'
import { Button } from '../../ui/index.ts'
import {
  EventGraphModal,
  MakeClipModal,
  MediaGalleryModal,
  ModelTierModal,
  PersonaModal,
} from './SagaModals.tsx'
import {
  fetchSagaSession,
  fetchSagaTtsUrl,
  forkSagaSession,
  type PublicSagaSpec,
  streamSagaTurn,
} from './sagaApi.ts'
import { sagaAudio } from './sagaAudio.ts'

const SPEAKER_ACCENT: Record<string, { border: string; badge: string }> = {
  selena: { border: 'border-logic', badge: 'border-logic/50 text-cream bg-logic/25' },
  scarlet: { border: 'border-onair', badge: 'border-onair/50 text-cream bg-onair/25' },
  vivienne: { border: 'border-drama', badge: 'border-drama/50 text-cream bg-drama/25' },
  mirelle: { border: 'border-saved', badge: 'border-saved/50 text-cream bg-saved/25' },
  caspian: { border: 'border-chaos', badge: 'border-chaos/50 text-cream bg-chaos/25' },
  luna: { border: 'border-marquee', badge: 'border-marquee/50 text-marquee bg-marquee/15' },
  kael: { border: 'border-marquee', badge: 'border-marquee/50 text-marquee bg-marquee/15' },
  player: { border: 'border-marquee', badge: 'border-marquee/50 text-marquee bg-marquee/15' },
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

const AUTO_SPEEDS = [0, 1, 1.5, 2] as const
const NOVEL_WINDOW_SIZE = 120

function formatClock(minutes: number): string {
  const wrapped = ((minutes % 1440) + 1440) % 1440
  const hh = String(Math.floor(wrapped / 60)).padStart(2, '0')
  const mm = String(wrapped % 60).padStart(2, '0')
  return `${hh}:${mm}`
}

/** GPU-accelerated image pre-warmer: decodes upcoming frames off-main-thread before tap! */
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
}: {
  src: string
  blinkSrc?: string | undefined
  alt: string
  focused: boolean
  side: 'center' | 'left' | 'right'
}) {
  const blinking = useHumanBlink(Boolean(blinkSrc))
  const posClass =
    side === 'center'
      ? 'left-1/2 -translate-x-1/2'
      : side === 'left'
        ? 'left-[4%] sm:left-[12%] md:left-[16%]'
        : 'right-[4%] sm:right-[12%] md:right-[16%]'

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 18, scale: focused ? 0.98 : 0.92 }}
      animate={{
        opacity: focused ? 1 : 0.72,
        y: [0, -4, 0],
        scale: focused ? 1.03 : 0.93,
        filter: focused ? 'brightness(1)' : 'brightness(0.66)',
      }}
      exit={{ opacity: 0, y: 12 }}
      transition={{
        opacity: { duration: 0.22 },
        scale: { duration: 0.24 },
        y: { duration: 4.4, repeat: Number.POSITIVE_INFINITY, ease: 'easeInOut' },
      }}
      className={`pointer-events-none absolute bottom-0 ${posClass} ${focused ? 'z-20' : 'z-10'} flex h-[68dvh] max-h-[820px] w-[72vw] max-w-[460px] items-end justify-center sm:h-[74dvh]`}
    >
      <div className="relative flex size-full items-end justify-center">
        <img
          src={src}
          alt={alt}
          decoding="async"
          className="max-h-full max-w-full object-contain object-bottom drop-shadow-2xl transition-opacity duration-180"
        />
        {/* Feathered eye-band real anime blink overlay: keeps hair/outfit 100% locked while real eyelashes close */}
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

  const [showColdOpen, setShowColdOpen] = useState(Boolean(saga.worldBible.coldOpenVideoUrl))
  const [session, setSession] = useState<SagaSessionState | null>(null)
  const [frames, setFrames] = useState<ResolvedSagaFrame[]>([])
  const [cursor, setCursor] = useState(0)
  const [choices, setChoices] = useState<SagaChoice[]>([])
  const [unlockedMedia, setUnlockedMedia] = useState<string[]>([])
  const [ending, setEnding] = useState<{ id: string; title: string; tone: string } | null>(null)

  const [mode, setMode] = useState<'drama' | 'novel'>('drama')
  const [uiHidden, setUiHidden] = useState(false)
  const [autoSpeedIdx, setAutoSpeedIdx] = useState(0)
  const [streaming, setStreaming] = useState(false)
  const [bannerMsg, setBannerMsg] = useState<string | null>(null)
  const [freeform, setFreeform] = useState('')
  const [forceInputOpen, setForceInputOpen] = useState(false)
  const [ttsEnabled, setTtsEnabled] = useState(false)
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>('md')
  const [modelTier, setModelTier] = useState<SagaModelTier>('aurora')
  const [bgmVol, setBgmVol] = useState(0.45)
  const [sfxVol, setSfxVol] = useState(0.75)

  const [openModal, setOpenModal] = useState<
    null | 'events' | 'media' | 'persona' | 'model' | 'clip' | 'audio'
  >(null)

  const abortRef = useRef<AbortController | null>(null)
  const autoSpeed = AUTO_SPEEDS[autoSpeedIdx] ?? 0
  const currentFrame = frames[cursor]
  const atLatestFrame = frames.length > 0 && cursor >= frames.length - 1

  const showToast = useCallback((msg: string) => {
    setBannerMsg(msg)
    window.setTimeout(() => setBannerMsg((cur) => (cur === msg ? null : cur)), 3200)
  }, [])

  const runTurn = useCallback(
    async (
      action:
        | { kind: 'start'; persona?: SagaPersona }
        | { kind: 'choice'; choiceId: string; label: string }
        | { kind: 'freeform'; text: string },
      overrides?: { memoryNote?: string; tier?: SagaModelTier },
    ) => {
      if (streaming) return
      sagaAudio.unlock()
      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      setStreaming(true)
      setEnding(null)
      setChoices([])
      setForceInputOpen(false)
      sagaAudio.stopVoice()

      let firstNewIdx = -1
      const res = await streamSagaTurn(
        storyId,
        {
          locale,
          ...(session?.sessionId && action.kind !== 'start' && { sessionId: session.sessionId }),
          modelTier: overrides?.tier ?? modelTier,
          ttsEnabled,
          ...(overrides?.memoryNote !== undefined && { memoryNote: overrides.memoryNote }),
          action,
        },
        (ev) => {
          if (ev.t === 'meta') {
            setSession(ev.session)
            prewarmImages(ev.preloadUrls)
          } else if (ev.t === 'beat') {
            setFrames((prev) => {
              const next = [...prev, ev.frame]
              if (firstNewIdx < 0) {
                firstNewIdx = prev.length
                setCursor(firstNewIdx)
              }
              return next
            })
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
      if (res.status === 402) {
        showToast(t('saga.notEnoughCoins'))
      }
    },
    [streaming, storyId, locale, session?.sessionId, modelTier, ttsEnabled, showToast, t],
  )

  const runTurnRef = useRef(runTurn)
  runTurnRef.current = runTurn
  const hasColdOpen = Boolean(saga.worldBible.coldOpenVideoUrl)

  // Initial session hydration or auto-start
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
          setShowColdOpen(false)
        } else if (!hasColdOpen) {
          void runTurnRef.current({ kind: 'start' })
        }
      })
      .catch(() => {
        if (active && !hasColdOpen) void runTurnRef.current({ kind: 'start' })
      })
    return () => {
      active = false
      abortRef.current?.abort()
      sagaAudio.stop()
    }
  }, [storyId, hasColdOpen])

  // Sync ambient orchestral BGM + Foley SFX + 3-frame GPU prewarm + per-character TTS playback
  useEffect(() => {
    if (!currentFrame) return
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

    if (!ttsEnabled || mode !== 'drama') {
      sagaAudio.stopVoice()
      return
    }
    let cancelled = false
    if (currentFrame.beat.kind === 'dialogue') {
      void fetchSagaTtsUrl(storyId, {
        text: currentFrame.beat.text,
        speaker: currentFrame.beat.speaker,
        expression: currentFrame.beat.expression,
        locale,
      }).then((url) => {
        if (!cancelled) sagaAudio.playVoice(url, currentFrame.beat.text, locale)
      })
    } else {
      sagaAudio.stopVoice()
    }
    // Pre-fetch next dialogue beat silently so advancing feels instantaneous (<50ms)
    const nextDialogue = upcoming.find((f) => f.beat.kind === 'dialogue')
    if (nextDialogue) {
      void fetchSagaTtsUrl(storyId, {
        text: nextDialogue.beat.text,
        speaker: nextDialogue.beat.speaker,
        expression: nextDialogue.beat.expression,
        locale,
      })
    }
    return () => {
      cancelled = true
    }
  }, [currentFrame, cursor, frames, ttsEnabled, mode, storyId, locale])

  // Auto-play frame advancement
  useEffect(() => {
    if (autoSpeed <= 0 || mode !== 'drama' || !currentFrame || atLatestFrame) return
    const baseMs = Math.max(1800, Math.min(4800, currentFrame.beat.text.length * 42))
    const timer = window.setTimeout(() => {
      setCursor((c) => Math.min(frames.length - 1, c + 1))
    }, baseMs / autoSpeed)
    return () => window.clearTimeout(timer)
  }, [autoSpeed, mode, currentFrame, atLatestFrame, frames.length])

  const advanceFrame = () => {
    sagaAudio.unlock()
    if (uiHidden) {
      setUiHidden(false)
      return
    }
    if (cursor < frames.length - 1) setCursor((c) => c + 1)
  }

  const handleFork = async () => {
    if (!session || !currentFrame) return
    const forked = await forkSagaSession(storyId, session.sessionId, currentFrame.frameIndex)
    if (!forked) {
      showToast(t('saga.clipNeedSignIn'))
      return
    }
    setSession(forked.session)
    setFrames(forked.frames)
    setCursor(Math.max(0, forked.frames.length - 1))
    setEnding(null)
    showToast(t('saga.forkDone', { frame: currentFrame.frameIndex }))
  }

  const submitFreeform = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = freeform.trim()
    if (!clean || streaming) return
    setFreeform('')
    void runTurn({ kind: 'freeform', text: clean })
  }

  const novelSlice = useMemo(() => {
    if (frames.length <= NOVEL_WINDOW_SIZE) return frames
    return frames.slice(frames.length - NOVEL_WINDOW_SIZE)
  }, [frames])

  // Full-bleed Cold-Open Cutscene Screen (lazy video loaded only here!)
  if (showColdOpen && saga.worldBible.coldOpenVideoUrl) {
    return (
      <div className="relative flex min-h-dvh w-full flex-col items-center justify-end overflow-hidden bg-ink text-cream">
        <video
          src={saga.worldBible.coldOpenVideoUrl}
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          className="absolute inset-0 size-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-ink/35" />
        <div className="relative z-10 flex w-full max-w-2xl flex-col items-center gap-4 px-6 pb-12 text-center">
          <span className="rounded-pill border border-marquee/50 bg-ink/80 px-4 py-1 font-display text-caption font-bold text-marquee backdrop-blur-md">
            {t('saga.headphonesHint')}
          </span>
          <h1 className="font-display text-display font-black text-cream drop-shadow-lg sm:text-hero">
            {keepThaiWords(title)}
          </h1>
          <p className="max-w-lg text-body text-cream/90">
            {keepThaiWords(saga.worldBible.premise)}
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <Button
              variant="primary"
              size="lg"
              onClick={() => {
                sagaAudio.unlock()
                setShowColdOpen(false)
                if (frames.length === 0) void runTurn({ kind: 'start' })
              }}
            >
              {t('saga.beginSaga')}
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const timeTint = TIME_TINT[currentFrame?.beat.timeOfDay ?? 'sunset']
  const hasSecondary = Boolean(currentFrame?.media.secondaryUrl)
  const isCgFrame = Boolean(currentFrame?.media.cgUrl)
  const cameraClass =
    currentFrame?.beat.camera === 'shake'
      ? 'animate-bounce'
      : currentFrame?.beat.camera === 'slow_zoom' || currentFrame?.beat.camera === 'close_up'
        ? 'scale-105'
        : 'scale-100'

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-ink text-cream select-none">
      {/* LAYER 1: Responsive Full-Bleed Backdrop + GPU Time-of-Day Shader */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {currentFrame?.media.backdropUrl && (
          <img
            src={currentFrame.media.backdropUrl}
            alt=""
            className={`size-full object-cover object-center transition-transform duration-700 ease-out ${cameraClass}`}
          />
        )}
        <div
          className={`absolute inset-0 bg-gradient-to-b ${timeTint} transition-colors duration-700`}
        />
      </div>

      {/* LAYER 2: Living 2-Character Focus/Dim Compositor with Real Eye-Blink */}
      {mode === 'drama' && !isCgFrame && currentFrame && (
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
              />
            )}
          </AnimatePresence>
        </div>
      )}

      {/* LAYER 3: Full-Impact Action Event CG (Multi-Device Ambient-Blur / Focal-Locked Cover) */}
      {mode === 'drama' && isCgFrame && currentFrame?.media.cgUrl && (
        <motion.div
          key={`cg-${currentFrame.frameIndex}`}
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.35 }}
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center overflow-hidden"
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

      {/* TOP HUD BAR (Hidden cleanly when 👁️ Hide UI is active) */}
      {!uiHidden && (
        <header className="relative z-30 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-ink/85 via-ink/45 to-transparent px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-4 sm:px-5">
          <div className="flex items-center gap-2">
            <Link
              href={home}
              className="inline-flex size-10 items-center justify-center rounded-pill border border-cream/20 bg-ink/75 text-cream backdrop-blur-md hover:border-marquee"
            >
              <IconX size={16} />
            </Link>
            <div className="flex flex-col">
              <span className="max-w-44 truncate font-display text-caption font-black text-cream sm:max-w-xs">
                {keepThaiWords(title)}
              </span>
              {session && (
                <span className="font-mono text-micro text-marquee tabular-nums">
                  {t('saga.rankLabel', { rank: session.rankLabel })} ·{' '}
                  {t('saga.dayLabel', { day: session.dayNumber })} ·{' '}
                  {formatClock(session.worldClockMin)}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMode((m) => (m === 'drama' ? 'novel' : 'drama'))}
              className="cursor-pointer rounded-pill border border-cream/20 bg-ink/75 px-3 py-1.5 font-display text-micro font-bold text-cream backdrop-blur-md hover:border-marquee"
            >
              {mode === 'drama' ? t('saga.novelMode') : t('saga.dramaMode')}
            </button>
            <button
              type="button"
              onClick={() => setOpenModal('events')}
              className="cursor-pointer rounded-pill border border-cream/20 bg-ink/75 px-3 py-1.5 font-display text-micro font-bold text-cream backdrop-blur-md hover:border-marquee tabular-nums"
            >
              {t('saga.events')} {session?.unlockedNodes.length ?? 0}/{saga.eventGraph.nodes.length}
            </button>
            <button
              type="button"
              onClick={() => setOpenModal('media')}
              className="cursor-pointer rounded-pill border border-cream/20 bg-ink/75 px-3 py-1.5 font-display text-micro font-bold text-cream backdrop-blur-md hover:border-marquee tabular-nums"
            >
              {t('saga.media')} {unlockedMedia.length}/{saga.totalMediaCount}
            </button>
            <button
              type="button"
              onClick={() => setOpenModal('persona')}
              className="hidden cursor-pointer rounded-pill border border-cream/20 bg-ink/75 px-3 py-1.5 font-display text-micro font-bold text-cream backdrop-blur-md hover:border-marquee sm:inline-flex"
            >
              {t('saga.persona')}
            </button>
            <button
              type="button"
              onClick={() => setOpenModal('model')}
              className="cursor-pointer rounded-pill border border-marquee/50 bg-ink/80 px-3 py-1.5 font-display text-micro font-black text-marquee backdrop-blur-md"
            >
              {SAGA_MODEL_DISPLAY[modelTier].shortName}
            </button>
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
              title={t('saga.voiceToggleHint')}
              className={`cursor-pointer rounded-pill border px-2.5 py-1.5 font-display text-micro font-bold backdrop-blur-md ${
                ttsEnabled
                  ? 'border-saved bg-saved/25 text-paper'
                  : 'border-cream/20 bg-ink/75 text-cream-dim hover:border-marquee hover:text-cream'
              }`}
            >
              {ttsEnabled ? t('saga.voiceOn') : t('saga.voiceOff')}
            </button>
            <button
              type="button"
              onClick={() => setOpenModal('audio')}
              className="cursor-pointer rounded-pill border border-cream/20 bg-ink/75 px-2.5 py-1.5 font-display text-micro font-bold text-cream backdrop-blur-md hover:border-marquee"
            >
              {t('saga.bgmVolume')}
            </button>
            <button
              type="button"
              onClick={() => setAutoSpeedIdx((i) => (i + 1) % AUTO_SPEEDS.length)}
              className={`cursor-pointer rounded-pill border px-2.5 py-1.5 font-display text-micro font-bold backdrop-blur-md ${
                autoSpeed > 0
                  ? 'border-marquee bg-marquee text-ink'
                  : 'border-cream/20 bg-ink/75 text-cream'
              }`}
            >
              {autoSpeed > 0 ? `×${autoSpeed}` : t('saga.autoPlay')}
            </button>
            <button
              type="button"
              onClick={() => setUiHidden(true)}
              className="cursor-pointer rounded-pill border border-cream/20 bg-ink/75 px-2.5 py-1.5 font-display text-micro font-bold text-cream backdrop-blur-md hover:border-marquee"
            >
              {t('saga.hideUi')}
            </button>
          </div>
        </header>
      )}

      {/* EVENT UNLOCK / TOAST BANNER */}
      {bannerMsg && !uiHidden && (
        <div className="pointer-events-none relative z-40 mx-auto mt-1 rounded-pill border border-marquee/60 bg-ink/90 px-4 py-1.5 font-display text-caption font-bold text-marquee shadow-float backdrop-blur-md">
          {bannerMsg}
        </div>
      )}

      {/* NOVEL MODE (Windowed Vertical Light-Novel Transcript) */}
      {mode === 'novel' ? (
        <main className="relative z-30 mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 [scrollbar-width:thin]">
          {novelSlice.map((f) => (
            <article
              key={f.frameIndex}
              className="flex flex-col gap-1.5 rounded-xl border border-cream/10 bg-ink/80 p-3.5 backdrop-blur-sm"
            >
              {f.beat.speakerName && (
                <span className="font-display text-caption font-black text-marquee">
                  {f.beat.speakerName}
                </span>
              )}
              {f.media.cgUrl && (
                <img
                  src={f.media.cgUrl}
                  alt=""
                  loading="lazy"
                  className="my-1 max-h-56 w-full rounded-lg object-cover"
                />
              )}
              <p
                className={`text-body leading-relaxed ${
                  f.beat.kind === 'thought' ? 'text-cream-dim italic' : 'text-cream'
                }`}
              >
                {keepThaiWords(f.beat.text)}
              </p>
            </article>
          ))}
        </main>
      ) : (
        /* DRAMA MODE: Tap anywhere on stage to advance frame + Translucent Floating Choices */
        <main className="relative z-30 flex flex-1 flex-col justify-end">
          <button
            type="button"
            aria-label={t('saga.tapToContinue')}
            onClick={advanceFrame}
            className="absolute inset-0 z-0 cursor-pointer"
          />
          {/* Floating Translucent Choices (positioned cleanly above scrim, never blocking faces) */}
          {!uiHidden && atLatestFrame && !streaming && choices.length > 0 && !ending && (
            <div className="relative z-10 mx-auto mb-3 flex w-full max-w-xl flex-col gap-2 px-4">
              {choices.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => void runTurn({ kind: 'choice', choiceId: ch.id, label: ch.label })}
                  className="w-full cursor-pointer rounded-2xl border border-cream/25 bg-ink/75 px-4 py-3 text-left font-display text-small font-bold text-cream backdrop-blur-md transition-all hover:border-marquee hover:bg-ink/90 active:scale-[0.99]"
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

          {/* CINEMA DRAMA SCRIM: Distinct visual grammar for Dialogue vs Narration vs Inner Thought */}
          {!uiHidden && (
            <div className="pointer-events-none relative z-10 bg-gradient-to-t from-ink via-ink/88 to-transparent px-4 pt-20 pb-[max(0.9rem,env(safe-area-inset-bottom))] sm:px-6">
              <div className="pointer-events-auto mx-auto flex w-full max-w-2xl flex-col gap-2">
                <AnimatePresence mode="wait">
                  {currentFrame?.beat.kind === 'dialogue' ? (
                    (() => {
                      const speakerKey = (currentFrame.beat.speaker ?? '').toLowerCase()
                      const accent = SPEAKER_ACCENT[speakerKey] ?? {
                        border: 'border-marquee',
                        badge: 'border-marquee/50 text-marquee bg-ink/85',
                      }
                      const speakerLabel =
                        currentFrame.beat.speaker === 'player'
                          ? (session?.persona.name ?? 'Kael')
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
                            “{keepThaiWords(currentFrame.beat.text)}”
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
                        ( {keepThaiWords(currentFrame.beat.text)} )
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
                        ? keepThaiWords(currentFrame.beat.text)
                        : t('saga.thinkingDirector')}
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
                    {session && frames.length >= 2 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          void handleFork()
                        }}
                        className="cursor-pointer rounded-pill border border-cream/15 px-2.5 py-1 hover:border-marquee hover:text-marquee"
                      >
                        {t('saga.fork')}
                      </button>
                    )}
                    {session && auth?.user && frames.length >= 4 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setOpenModal('clip')
                        }}
                        className="cursor-pointer rounded-pill border border-marquee/40 px-2.5 py-1 font-bold text-marquee hover:bg-marquee hover:text-ink"
                      >
                        {t('saga.makeClip')}
                      </button>
                    )}
                    {!atLatestFrame && (
                      <span className="animate-pulse font-bold text-marquee">
                        {t('saga.tapToContinue')} ›
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      )}

      {/* CONTEXTUAL FREEFORM INPUT BAR: Only appears on final frame (or when user clicks "Type now") */}
      {!uiHidden && (mode === 'novel' || atLatestFrame || forceInputOpen) && (
        <motion.form
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          onSubmit={submitFreeform}
          className="relative z-30 border-t border-cream/10 bg-ink/95 px-3 pt-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-6"
        >
          <div className="mx-auto flex w-full max-w-2xl items-center gap-2">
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
        </motion.form>
      )}

      {/* AUDIO MIXER DRAWER */}
      {openModal === 'audio' && (
        <div className="fixed right-4 bottom-20 z-50 flex w-72 flex-col gap-3 rounded-card border-2 border-cream/20 bg-ink-soft p-4 shadow-offset-onair">
          <div className="flex items-center justify-between">
            <strong className="font-display text-caption font-black text-cream">
              {t('saga.audioTitle')}
            </strong>
            <button
              type="button"
              onClick={() => setOpenModal(null)}
              className="cursor-pointer text-cream-dim hover:text-cream"
            >
              <IconX size={14} />
            </button>
          </div>
          <label className="flex flex-col gap-1 text-caption text-cream-dim">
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
          <label className="flex flex-col gap-1 text-caption text-cream-dim">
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
          <div className="flex items-center justify-between border-t border-cream/10 pt-2.5 text-caption text-cream-dim">
            <span>{t('saga.fontSize')}</span>
            <div className="flex gap-1">
              {(['sm', 'md', 'lg'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setFontSize(sz)}
                  className={`cursor-pointer rounded-md border px-2 py-0.5 font-display text-micro font-bold uppercase ${
                    fontSize === sz
                      ? 'border-marquee bg-marquee text-ink'
                      : 'border-cream/15 bg-ink text-cream-dim hover:text-cream'
                  }`}
                >
                  {sz === 'sm' ? 'S' : sz === 'md' ? 'M' : 'L'}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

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
    </div>
  )
}
