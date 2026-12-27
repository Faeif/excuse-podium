import { matchesLiveWord, RECORDING_LEVEL_INTERVAL_MS } from '@ep/contracts'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../lib/thaiWrap.ts'
import { play } from '../sfx/sfx.ts'
import { closeMicrophone, openMicrophone } from '../sfx/speakers.ts'
import { AudioLevelMeter, WordCueCard } from '../ui/index.ts'
import { createCaptureMeter } from './captureMeter.ts'
import {
  getAudioFileExtension,
  pickSupportedAudioMime,
  supportsLiveSonioxContainer,
} from './mediaSupport.ts'
import {
  SonioxRealtimeClient,
  type SonioxSttSessionConfig,
  type SonioxTranscriptSnapshot,
} from './sonioxClient.ts'

export type RecorderMode =
  'prep' | 'waiting-ready' | 'connecting' | 'recording' | 'mic-blocked' | 'typing' | 'submitted'

export interface RecorderSubmission {
  inputMethod: 'voice' | 'text'
  transcript: string
  durationSeconds: number
  audioBlob: Blob | null
  mimeType: string | null
  fileExtension: string | null
  detectedLanguages: string[]
  tokens: SonioxTranscriptSnapshot['tokens']
}

export interface DefendantRecorderProps {
  displayName: string
  seat: number
  situation?: string
  twist?: string
  challenge?: { title: string; rule: string; points: number } | null
  maxSeconds?: number
  mustWords: readonly string[]
  bannedWords: readonly string[]
  /** What one must-say word adds to the score in this room. */
  mustPoints?: number
  /** What one banned word does to the score in this room. */
  bannedPoints?: number
  readyCount?: number
  totalDefendants?: number
  /** Driven by server FSM: when true, recording starts automatically in sync with room. */
  isRecordingPhase?: boolean
  captureDeadlineMs?: number
  onReady?: () => void
  onLevel?: (level: number) => void
  resumeAsText?: boolean
  onCaptureStart?: () => void
  requestSttConfig?: () => Promise<SonioxSttSessionConfig | null>
  onSubmit: (submission: RecorderSubmission) => unknown
}

const MAX_TRANSCRIPT_CHARS = 600
// Browsers choose up to 192 kbit/s, and a host may allow 45 s: that would not fit the 1 MB an upload may have.
const AUDIO_BITS_PER_SECOND = 64_000
const MAX_TYPING_CHARS = 140

export function sanitizeTypedTranscript(raw: string, maxCodePoints = MAX_TYPING_CHARS): string {
  const cleaned = raw
    .normalize('NFC')
    .replace(/\u0e4d\u0e32/g, '\u0e33')
    .replace(/[\p{Cc}\p{Cf}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return [...cleaned].slice(0, maxCodePoints).join('')
}

export function DefendantRecorder({
  displayName,
  seat,
  situation,
  twist,
  challenge = null,
  maxSeconds = 15,
  mustWords,
  bannedWords,
  mustPoints = 5,
  bannedPoints = -5,
  readyCount = 0,
  totalDefendants = 3,
  isRecordingPhase = false,
  captureDeadlineMs,
  onReady,
  onLevel,
  onCaptureStart,
  resumeAsText = false,
  requestSttConfig,
  onSubmit,
}: DefendantRecorderProps) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<RecorderMode>(resumeAsText ? 'typing' : 'prep')
  const [secondsLeft, setSecondsLeft] = useState(maxSeconds)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [micLevel, setMicLevel] = useState(0)
  const [transcript, setTranscript] = useState('')
  const [typedText, setTypedText] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [submittedQuote, setSubmittedQuote] = useState('')
  const [submittedLabel, setSubmittedLabel] = useState('')

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const sonioxRef = useRef<SonioxRealtimeClient | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const startedAtRef = useRef<number>(0)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const meterRef = useRef<ReturnType<typeof createCaptureMeter>>(null)
  const onLevelRef = useRef(onLevel)
  onLevelRef.current = onLevel
  const onCaptureStartRef = useRef(onCaptureStart)
  onCaptureStartRef.current = onCaptureStart
  const startingRef = useRef(false)
  const mountedRef = useRef(true)
  const sessionIdRef = useRef(0)
  const transcriptRef = useRef('')
  const languagesRef = useRef<string[]>([])
  const tokensRef = useRef<SonioxTranscriptSnapshot['tokens']>([])
  const prevHitsRef = useRef({ must: 0, banned: 0 })

  const activeText =
    mode === 'typing' ? typedText : mode === 'submitted' ? submittedQuote : transcript
  const matchedMust = useMemo(
    () => mustWords.filter((w) => matchesLiveWord(activeText, w)),
    [activeText, mustWords],
  )
  const hitBanned = useMemo(
    () => bannedWords.filter((w) => matchesLiveWord(activeText, w)),
    [activeText, bannedWords],
  )

  // Silent haptics during recording (no audio beep per ADR-008)
  useEffect(() => {
    if (mode !== 'recording') return
    if (matchedMust.length > prevHitsRef.current.must) {
      navigator.vibrate?.(20)
    }
    if (hitBanned.length > prevHitsRef.current.banned) {
      navigator.vibrate?.([40, 30, 40])
    }
    prevHitsRef.current = { must: matchedMust.length, banned: hitBanned.length }
  }, [mode, matchedMust.length, hitBanned.length])

  const cleanupCapture = useCallback(() => {
    sessionIdRef.current += 1
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    const mr = mediaRecorderRef.current
    if (mr) {
      mr.ondataavailable = null
      mr.onstop = null
      if (mr.state !== 'inactive') {
        try {
          mr.stop()
        } catch {
          // Ignore stop errors during teardown
        }
      }
      mediaRecorderRef.current = null
    }
    meterRef.current?.close()
    meterRef.current = null
    sonioxRef.current?.close()
    sonioxRef.current = null
    if (streamRef.current) {
      closeMicrophone(streamRef.current)
      streamRef.current = null
    }
    startingRef.current = false
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      cleanupCapture()
    }
  }, [cleanupCapture])

  const stopRecording = useCallback(() => {
    const mr = mediaRecorderRef.current
    if (mr && mr.state !== 'inactive') {
      mr.stop()
    }
  }, [])

  const startRecording = useCallback(async () => {
    if (startingRef.current || mediaRecorderRef.current) return
    startingRef.current = true
    const sessionId = ++sessionIdRef.current
    setErrorMsg(null)
    setMode('connecting')

    const mimeType = pickSupportedAudioMime()
    if (!mimeType || !navigator.mediaDevices?.getUserMedia) {
      startingRef.current = false
      setMode('mic-blocked')
      setErrorMsg(t('voice.recorder.micUnsupportedError'))
      return
    }

    try {
      const [stream, sttConfig] = await Promise.all([
        openMicrophone(),
        requestSttConfig ? requestSttConfig().catch(() => null) : Promise.resolve(null),
      ])

      if (!mountedRef.current || sessionIdRef.current !== sessionId) {
        closeMicrophone(stream)
        return
      }

      if (captureDeadlineMs !== undefined && Date.now() >= captureDeadlineMs) {
        closeMicrophone(stream)
        startingRef.current = false
        setMode('mic-blocked')
        return
      }

      streamRef.current = stream
      chunksRef.current = []
      transcriptRef.current = ''
      languagesRef.current = []
      tokensRef.current = []
      prevHitsRef.current = { must: 0, banned: 0 }
      setTranscript('')

      if (
        sttConfig &&
        !sttConfig.tempApiKey.startsWith('mock_') &&
        supportsLiveSonioxContainer(mimeType)
      ) {
        const client = new SonioxRealtimeClient(sttConfig, {
          onUpdate: (snap) => {
            if (!mountedRef.current || sessionIdRef.current !== sessionId) return
            transcriptRef.current = snap.fullText
            languagesRef.current = snap.detectedLanguages
            tokensRef.current = snap.tokens
            setTranscript(snap.fullText)
          },
        })
        sonioxRef.current = client
        try {
          await client.connect(2500)
        } catch {
          client.close()
          if (sonioxRef.current === client) sonioxRef.current = null
        }
        if (!mountedRef.current || sessionIdRef.current !== sessionId) {
          cleanupCapture()
          return
        }
      }

      if (captureDeadlineMs !== undefined && Date.now() >= captureDeadlineMs) {
        cleanupCapture()
        setMode('mic-blocked')
        return
      }
      const recorder = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
      })
      mediaRecorderRef.current = recorder
      startedAtRef.current = Date.now()
      const stopAt = Math.min(
        startedAtRef.current + maxSeconds * 1000,
        captureDeadlineMs ?? Number.POSITIVE_INFINITY,
      )
      const secondsUntilStop = () => Math.max(0, Math.ceil((stopAt - Date.now()) / 1000))
      setSecondsLeft(secondsUntilStop())
      setElapsedSeconds(0)
      setMode('recording')

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          chunksRef.current.push(ev.data)
          sonioxRef.current?.sendAudioChunk(ev.data)
        }
      }

      recorder.onstop = () => {
        void (async () => {
          if (!mountedRef.current || sessionIdRef.current !== sessionId) return
          const elapsedSec = Math.min(
            maxSeconds,
            Math.max(0.1, Number(((Date.now() - startedAtRef.current) / 1000).toFixed(1))),
          )
          const finalSnap = sonioxRef.current ? await sonioxRef.current.finishAndFlush(1200) : null
          if (!mountedRef.current || sessionIdRef.current !== sessionId) return
          const finalTranscript = sanitizeTypedTranscript(
            finalSnap?.fullText || transcriptRef.current,
            MAX_TRANSCRIPT_CHARS,
          )
          const finalLangs = finalSnap?.detectedLanguages ?? languagesRef.current
          const finalTokens = finalSnap?.tokens ?? tokensRef.current
          const audioBlob = new Blob(chunksRef.current, { type: mimeType })
          cleanupCapture()
          // ADR-008: never play speaker SFX while synchronized multiplayer capture may be active
          if (captureDeadlineMs === undefined) play('boing')
          setSubmittedQuote(finalTranscript || t('voice.recorder.submittedVoiceQuoteFallback'))
          setSubmittedLabel(
            t('voice.recorder.submittedVoiceLabel', { seconds: elapsedSec.toFixed(1) }),
          )
          setMode('submitted')
          const outcome = await onSubmit({
            inputMethod: 'voice',
            transcript: finalTranscript,
            durationSeconds: elapsedSec,
            audioBlob,
            mimeType,
            fileExtension: getAudioFileExtension(mimeType),
            detectedLanguages: finalLangs,
            tokens: finalTokens,
          })
          if (outcome === false && mountedRef.current) {
            if (finalTranscript) setTypedText(finalTranscript.slice(0, MAX_TYPING_CHARS))
            setMode('typing')
          }
        })()
      }

      recorder.start(250)
      onCaptureStartRef.current?.()
      try {
        meterRef.current = createCaptureMeter(stream)
      } catch {
        meterRef.current = null
      }
      let lastSampleAt = 0
      timerRef.current = setInterval(() => {
        const now = Date.now()
        const level = meterRef.current?.read()
        if (level !== undefined && level !== null) {
          setMicLevel(level)
          if (now - lastSampleAt >= RECORDING_LEVEL_INTERVAL_MS) {
            onLevelRef.current?.(level)
            lastSampleAt = now
          }
        }
        setElapsedSeconds((now - startedAtRef.current) / 1000)
        setSecondsLeft(secondsUntilStop())
        if (now >= stopAt) stopRecording()
      }, 200)
    } catch {
      cleanupCapture()
      if (mountedRef.current) {
        setMode('mic-blocked')
        setErrorMsg(t('voice.recorder.micPermissionError'))
      }
    }
  }, [captureDeadlineMs, cleanupCapture, maxSeconds, onSubmit, requestSttConfig, stopRecording, t])

  // Sync multiplayer recording start with server FSM RECORD phase
  useEffect(() => {
    if (captureDeadlineMs !== undefined && !isRecordingPhase && mode === 'recording') {
      stopRecording()
    }
    if (isRecordingPhase && (mode === 'prep' || mode === 'waiting-ready')) {
      void startRecording()
    }
  }, [captureDeadlineMs, isRecordingPhase, mode, startRecording, stopRecording])

  const handleReadyTap = () => {
    play('tap')
    onReady?.()
    if (totalDefendants <= 1 || isRecordingPhase) {
      void startRecording()
    } else {
      setMode('waiting-ready')
    }
  }

  const submitTyped = () => {
    const clean = sanitizeTypedTranscript(typedText, MAX_TYPING_CHARS)
    if (!clean) return
    cleanupCapture()
    if (captureDeadlineMs === undefined) play('boing')
    setSubmittedQuote(clean)
    setSubmittedLabel(t('voice.recorder.submittedTypedLabel'))
    setMode('submitted')
    void Promise.resolve(
      onSubmit({
        inputMethod: 'text',
        transcript: clean,
        durationSeconds: 0,
        audioBlob: null,
        mimeType: null,
        fileExtension: null,
        detectedLanguages: [],
        tokens: [],
      }),
    ).then((outcome) => {
      if (outcome === false && mountedRef.current) setMode('typing')
    })
  }

  const statusBadge =
    mode === 'recording'
      ? t('voice.recorder.badge.recording')
      : mode === 'submitted'
        ? t('voice.recorder.badge.sent')
        : mode === 'waiting-ready'
          ? `${readyCount}/${totalDefendants}`
          : mode === 'mic-blocked'
            ? t('voice.recorder.badge.micOff')
            : mode === 'typing'
              ? t('voice.recorder.badge.typing')
              : t('voice.recorder.badge.ready')

  const isRecording = mode === 'recording'
  const isUrgent = isRecording && secondsLeft <= 5
  const timeFraction = Math.max(0, Math.min(1, secondsLeft / Math.max(1, maxSeconds)))

  return (
    <section
      aria-label={t('voice.recorder.sectionAria')}
      className={`mx-auto flex w-full max-w-md flex-col gap-3.5 rounded-card border-3 bg-ink-soft p-4 text-cream transition-colors duration-fast ${
        isRecording
          ? 'border-onair shadow-offset-onair'
          : mode === 'submitted'
            ? 'border-saved shadow-offset-saved'
            : 'border-ink shadow-offset-marquee'
      }`}
    >
      {/* Broadcast Console Header */}
      <header className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <p className="font-display text-caption font-bold tracking-wide text-marquee">
            {t('voice.recorder.seatHeader', { seat, displayName })}
          </p>
          <h2 className="font-display text-heading leading-tight font-black italic text-cream">
            {isRecording
              ? t('voice.recorder.titleRecording')
              : mode === 'waiting-ready'
                ? t('voice.recorder.titleWaiting')
                : t('voice.recorder.titleDefault', { seconds: maxSeconds })}
          </h2>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-pill border-2 border-ink px-3 py-1 font-display text-caption font-extrabold ${
            isRecording
              ? 'bg-onair text-cream'
              : mode === 'submitted'
                ? 'bg-saved text-ink'
                : 'bg-marquee text-ink'
          }`}
        >
          {isRecording && (
            <span className="relative flex size-2" aria-hidden="true">
              <span className="absolute inline-flex size-full animate-ping rounded-pill bg-cream/80 motion-reduce:animate-none" />
              <span className="relative inline-flex size-2 rounded-pill bg-cream" />
            </span>
          )}
          <span>{statusBadge}</span>
        </span>
      </header>

      {/* Crisp Cream Cue Card — instantly readable under 15s pressure */}
      {situation && (
        <div className="flex flex-col gap-2 rounded-card border-3 border-ink bg-cream p-3.5 text-ink shadow-stage">
          <p className="font-display text-caption font-bold text-muted-on-cream">
            {t('voice.recorder.promptLabel')}
          </p>
          <p className="font-display text-lead leading-snug font-black text-ink">
            {keepThaiWords(situation)}
          </p>
          {twist && (
            <p className="rounded-md border-l-4 border-onair bg-onair/10 px-2.5 py-1.5 font-display text-small font-bold text-onair">
              {t('twist.line', { ns: 'cards', text: keepThaiWords(twist) })}
            </p>
          )}
          {challenge && (
            <p className="rounded-md border-2 border-ink bg-marquee px-2.5 py-1.5 font-display text-caption font-extrabold text-ink">
              {t('voice.recorder.challengeLine', {
                title: challenge.title,
                rule: challenge.rule,
                points: challenge.points,
              })}
            </p>
          )}
        </div>
      )}

      {/* Mini Sabotage Playing Cards — Green = MUST SAY, Red = BANNED */}
      <div className="grid grid-cols-2 gap-2.5">
        <WordCueCard
          tone="saved"
          header={t(
            matchedMust.length > 0 ? 'voice.recorder.mustDone' : 'voice.recorder.mustTodo',
            {
              points: mustPoints,
            },
          )}
          content={mustWords.length > 0 ? mustWords.join(' · ') : t('voice.recorder.mustEmpty')}
          triggered={matchedMust.length > 0}
          showCheckmark
        />
        <WordCueCard
          tone="onair"
          header={t(
            hitBanned.length > 0 ? 'voice.recorder.bannedHit' : 'voice.recorder.bannedSafe',
            { points: bannedPoints },
          )}
          content={
            bannedWords.length > 0 ? bannedWords.join(' · ') : t('voice.recorder.bannedEmpty')
          }
          triggered={hitBanned.length > 0}
        />
      </div>

      {mode === 'prep' && (
        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleReadyTap}
            className="w-full cursor-pointer rounded-pill border-3 border-ink bg-saved px-4 py-3.5 font-display text-title font-black text-ink shadow-offset-marquee transition-transform duration-fast ease-pop hover:-translate-y-0.5 active:translate-x-press active:translate-y-press active:shadow-none"
          >
            {t('voice.recorder.readyCta', { ready: readyCount, total: totalDefendants })}
          </button>
          <button
            type="button"
            onClick={() => setMode('typing')}
            className="min-h-11 w-full cursor-pointer rounded-pill border-2 border-cream/25 bg-ink/80 px-4 py-2 font-body text-small font-semibold text-cream-dim transition-colors hover:border-marquee hover:text-cream"
          >
            {t('voice.recorder.switchToTypeHint')}
          </button>
        </div>
      )}

      {mode === 'waiting-ready' && (
        <div className="rounded-card border-2 border-saved bg-ink p-4 text-center">
          <p className="font-display text-lead font-extrabold text-saved">
            {t('voice.recorder.waitingCount', { ready: readyCount, total: totalDefendants })}
          </p>
          <p className="mt-1 text-small text-cream-dim">
            {t('voice.recorder.waitingHint', { seconds: maxSeconds })}
          </p>
        </div>
      )}

      {mode === 'connecting' && (
        <div className="rounded-card border-2 border-marquee bg-ink p-4 text-center">
          <p className="font-display text-lead font-bold text-marquee">
            {t('voice.recorder.connectingMic')}
          </p>
        </div>
      )}

      {isRecording && (
        <div className="flex flex-col gap-3">
          {/* Live ON-AIR Mic Equalizer + Countdown Console */}
          <div
            className={`flex flex-col gap-2.5 rounded-card border-2 bg-ink p-3.5 transition-colors ${
              isUrgent ? 'border-onair' : 'border-marquee/60'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <AudioLevelMeter level={micLevel} urgent={isUrgent} />
                <span className="font-body text-micro font-semibold text-cream-dim">
                  {t('voice.recorder.badge.recording')}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-caption font-bold text-cream-dim">
                  {t('voice.recorder.timeLeft')}
                </span>
                <span
                  className={`font-display text-hero leading-none font-black tabular-nums ${
                    isUrgent
                      ? 'animate-pulse text-onair motion-reduce:animate-none'
                      : 'text-marquee'
                  }`}
                >
                  {secondsLeft}
                </span>
              </div>
            </div>

            <div
              aria-hidden="true"
              className="h-2.5 w-full overflow-hidden rounded-pill bg-cream/15"
            >
              <div
                style={{ transform: `scaleX(${timeFraction})` }}
                className={`h-full origin-left rounded-pill transition-transform duration-300 ease-linear motion-reduce:transition-none ${
                  isUrgent ? 'bg-onair' : 'bg-marquee'
                }`}
              />
            </div>
          </div>

          {/* Primary Submit CTA */}
          <button
            type="button"
            onClick={stopRecording}
            disabled={elapsedSeconds < 2}
            className={`w-full cursor-pointer rounded-pill border-3 border-ink px-4 py-3.5 font-display text-title font-black transition-transform duration-fast ease-pop active:translate-x-press active:translate-y-press active:shadow-none disabled:cursor-not-allowed disabled:opacity-60 ${
              elapsedSeconds < 2
                ? 'bg-onair text-cream shadow-stage'
                : 'bg-marquee text-ink shadow-offset-onair hover:-translate-y-0.5'
            }`}
          >
            {elapsedSeconds < 2
              ? t('voice.recorder.minDurationGuard')
              : t('voice.recorder.submitExcuse')}
          </button>

          {/* Live Transcript Subtitle Bubble */}
          <div className="min-h-16 rounded-card border-2 border-cream/20 bg-ink/85 px-3.5 py-2.5">
            <p className="font-body text-body leading-snug text-cream">
              {transcript || (
                <span className="text-cream-dim">{t('voice.recorder.listeningPlaceholder')}</span>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              cleanupCapture()
              setMode('typing')
            }}
            className="mx-auto min-h-11 cursor-pointer rounded-pill border-2 border-cream/20 bg-ink/60 px-4 py-1.5 font-body text-caption font-semibold text-cream-dim transition-colors hover:border-marquee hover:text-cream"
          >
            {t('voice.recorder.micFailedSwitchType')}
          </button>
        </div>
      )}

      {mode === 'mic-blocked' && (
        <div className="flex flex-col gap-3 rounded-card border-2 border-onair bg-ink p-3.5">
          <p className="font-display text-lead font-bold text-onair">
            {t('voice.recorder.micBlockedTitle')}
          </p>
          <p className="text-small text-cream-dim">{errorMsg}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void startRecording()}
              className="min-h-11 flex-1 cursor-pointer rounded-pill border-2 border-ink bg-marquee px-3 py-2.5 font-display text-label font-extrabold text-ink"
            >
              {t('voice.recorder.retryMic')}
            </button>
            <button
              type="button"
              onClick={() => setMode('typing')}
              className="min-h-11 flex-1 cursor-pointer rounded-pill border-2 border-ink bg-saved px-3 py-2.5 font-display text-label font-extrabold text-ink"
            >
              {t('voice.recorder.typeInstead')}
            </button>
          </div>
        </div>
      )}

      {mode === 'typing' && (
        <div className="flex flex-col gap-3">
          <textarea
            value={typedText}
            onChange={(e) => setTypedText(e.target.value.slice(0, MAX_TYPING_CHARS))}
            placeholder={t('voice.recorder.typePlaceholder')}
            rows={3}
            className="w-full rounded-card border-3 border-ink bg-paper p-3.5 font-body text-body font-semibold text-ink placeholder:font-normal placeholder:text-muted-on-cream focus:border-marquee focus:outline-none"
          />
          <div className="flex items-center justify-between text-caption text-cream-dim">
            <span className="tabular-nums">
              {t('common.charsCount', { count: typedText.length, max: MAX_TYPING_CHARS })}
            </span>
            <button
              type="button"
              onClick={() => setMode('prep')}
              className="min-h-11 cursor-pointer rounded-pill border border-cream/25 px-3 py-1 font-semibold hover:border-marquee hover:text-cream"
            >
              {t('voice.recorder.backToMic')}
            </button>
          </div>
          <button
            type="button"
            disabled={!typedText.trim()}
            onClick={submitTyped}
            className="w-full cursor-pointer rounded-pill border-3 border-ink bg-marquee px-4 py-3.5 font-display text-title font-black text-ink shadow-offset-onair transition-transform duration-fast ease-pop hover:-translate-y-0.5 active:translate-x-press active:translate-y-press active:shadow-none disabled:opacity-50"
          >
            {t('voice.recorder.submitExcuse')}
          </button>
        </div>
      )}

      {mode === 'submitted' && (
        <div className="flex flex-col gap-2.5 rounded-card border-3 border-ink bg-saved p-4 text-ink shadow-offset-marquee">
          <p className="font-display text-title font-black">{submittedLabel}</p>
          <p className="rounded-md border-2 border-ink bg-paper px-3 py-2 font-body text-body font-bold text-ink">
            “{submittedQuote}”
          </p>
          <p className="font-body text-small font-semibold text-ink/80">
            {t('voice.recorder.submittedLookUpHint')}
          </p>
        </div>
      )}
    </section>
  )
}
