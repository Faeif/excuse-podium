import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { signIn } from '../lib/auth-client.ts'
import {
  type ClonedVoiceItem,
  deleteClonedVoice,
  evaluateClipQuality,
  fetchClonedVoices,
  formatBytesCompact,
  pollClonedVoiceStatus,
  submitVoiceClone,
  VOICE_CLONE_COST_COINS,
  VOICE_CLONE_HARD_MAX_SEC,
} from '../lib/voiceClone.ts'
import { play } from '../sfx/sfx.ts'
import { Button, Card, Pill } from '../ui/index.ts'
import { ClonedVoicesList } from './ClonedVoicesList.tsx'
import { getAudioFileExtension, pickSupportedAudioMime } from './mediaSupport.ts'

type CaptureTab = 'record' | 'upload'

interface CapturedClip {
  blob: Blob
  filename: string
  url: string
  durationSec: number | null
  peakLevel: number | null
}

const POLL_INTERVAL_MS = 2_500

export function VoiceCloneStudio() {
  const { t, i18n } = useTranslation()
  const [tab, setTab] = useState<CaptureTab>('record')
  const [scriptLang, setScriptLang] = useState<'th' | 'en'>(() =>
    i18n.language.startsWith('th') ? 'th' : 'en',
  )
  const [isRecording, setIsRecording] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [micLevel, setMicLevel] = useState(0)
  const [clip, setClip] = useState<CapturedClip | null>(null)
  const [voiceName, setVoiceName] = useState('')
  const [consentChecked, setConsentChecked] = useState(false)

  const [configured, setConfigured] = useState(true)
  const [unauthorized, setUnauthorized] = useState(false)
  const [voices, setVoices] = useState<ClonedVoiceItem[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const rafRef = useRef<number | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const peakRef = useRef(0)
  const startedAtRef = useRef(0)

  const releaseClip = useCallback((next: CapturedClip | null) => {
    setClip((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url)
      return next
    })
  }, [])

  const stopMicResources = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (streamRef.current) {
      for (const tr of streamRef.current.getTracks()) tr.stop()
      streamRef.current = null
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined)
      audioCtxRef.current = null
    }
    setMicLevel(0)
  }, [])

  useEffect(() => {
    let active = true
    void fetchClonedVoices()
      .then((res) => {
        if (!active) return
        if (res.unauthorized) {
          setUnauthorized(true)
          return
        }
        setUnauthorized(false)
        setConfigured(res.configured)
        setVoices(res.voices)
      })
      .catch(() => undefined)
    return () => {
      active = false
      stopMicResources()
    }
  }, [stopMicResources])

  // Poll any in-flight processing cloned voices until ready or failed
  const hasProcessing = voices.some((v) => v.status === 'processing' || v.status === 'not_computed')
  useEffect(() => {
    if (!hasProcessing) return
    const interval = window.setInterval(() => {
      const pending = voices.filter((v) => v.status === 'processing' || v.status === 'not_computed')
      for (const item of pending) {
        void pollClonedVoiceStatus(item.voiceId).then((updated) => {
          if (!updated) return
          setVoices((prev) => prev.map((v) => (v.voiceId === updated.voiceId ? updated : v)))
        })
      }
    }, POLL_INTERVAL_MS)
    return () => window.clearInterval(interval)
  }, [hasProcessing, voices])

  const startRecording = async () => {
    setErrorMsg(null)
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg(t('voiceClone.errorMicDenied'))
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      streamRef.current = stream
      const mime = pickSupportedAudioMime(
        typeof MediaRecorder !== 'undefined' ? MediaRecorder : undefined,
      )
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream)
      recorderRef.current = recorder
      chunksRef.current = []
      peakRef.current = 0
      startedAtRef.current = Date.now()
      setElapsedSec(0)
      releaseClip(null)

      if (typeof window !== 'undefined' && window.AudioContext) {
        const ctx = new window.AudioContext()
        audioCtxRef.current = ctx
        const source = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 512
        source.connect(analyser)
        const samples = new Uint8Array(analyser.fftSize)
        const tickMeter = () => {
          analyser.getByteTimeDomainData(samples)
          let maxDelta = 0
          for (const sample of samples) {
            const delta = Math.abs(sample - 128) / 128
            if (delta > maxDelta) maxDelta = delta
          }
          if (maxDelta > peakRef.current) peakRef.current = maxDelta
          setMicLevel(Math.min(1, maxDelta * 2.4))
          rafRef.current = window.requestAnimationFrame(tickMeter)
        }
        rafRef.current = window.requestAnimationFrame(tickMeter)
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data)
      }
      recorder.onstop = () => {
        const durationSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
        const finalMime = recorder.mimeType || mime || 'audio/webm'
        const blob = new Blob(chunksRef.current, { type: finalMime })
        const ext = getAudioFileExtension(finalMime)
        releaseClip({
          blob,
          filename: `voice-sample.${ext}`,
          url: URL.createObjectURL(blob),
          durationSec,
          peakLevel: peakRef.current,
        })
        stopMicResources()
        setIsRecording(false)
      }

      recorder.start(250)
      setIsRecording(true)
      play('tap')

      timerRef.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - startedAtRef.current) / 1000)
        setElapsedSec(sec)
        if (sec >= VOICE_CLONE_HARD_MAX_SEC) {
          recorder.stop()
        }
      }, 250)
    } catch {
      stopMicResources()
      setErrorMsg(t('voiceClone.errorMicDenied'))
    }
  }

  const stopRecording = () => {
    play('tap')
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop()
    }
  }

  const handleFilePick = (file: File | undefined) => {
    setErrorMsg(null)
    if (!file) return
    releaseClip({
      blob: file,
      filename: file.name,
      url: URL.createObjectURL(file),
      durationSec: null,
      peakLevel: null,
    })
  }

  const quality = clip
    ? evaluateClipQuality({
        durationSec: clip.durationSec,
        sizeBytes: clip.blob.size,
        peakLevel: clip.peakLevel,
      })
    : null

  const qualityTextKey =
    quality === 'good'
      ? 'voiceClone.qualityGood'
      : quality === 'too_short'
        ? 'voiceClone.qualityTooShort'
        : quality === 'too_long'
          ? 'voiceClone.qualityTooLong'
          : quality === 'too_quiet'
            ? 'voiceClone.qualityTooQuiet'
            : quality === 'too_large'
              ? 'voiceClone.qualityTooLarge'
              : null

  const canSubmit =
    Boolean(clip) &&
    quality !== 'too_long' &&
    quality !== 'too_large' &&
    voiceName.trim().length >= 2 &&
    consentChecked &&
    configured &&
    !unauthorized &&
    !isSubmitting

  const handleSubmit = async () => {
    if (!clip || !canSubmit) return
    setIsSubmitting(true)
    setErrorMsg(null)
    play('tap')
    try {
      const res = await submitVoiceClone({
        name: voiceName.trim(),
        file: clip.blob,
        filename: clip.filename,
      })
      if (!res.ok) {
        if (res.status === 401) {
          setUnauthorized(true)
          setErrorMsg(t('voiceClone.authRequiredNotice'))
        } else if (res.status === 402) {
          setErrorMsg(t('voiceClone.errorInsufficientCoins', { cost: VOICE_CLONE_COST_COINS }))
        } else if (res.refunded) {
          setErrorMsg(t('voiceClone.errorRefunded'))
        } else {
          setErrorMsg(t('voiceClone.errorGeneric'))
        }
        return
      }
      setVoices((prev) => [res.voice, ...prev])
      setVoiceName('')
      setConsentChecked(false)
      releaseClip(null)
    } catch {
      setErrorMsg(t('voiceClone.errorGeneric'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async (voiceId: string) => {
    setDeletingId(voiceId)
    try {
      const ok = await deleteClonedVoice(voiceId)
      if (ok) {
        setVoices((prev) => prev.filter((v) => v.voiceId !== voiceId))
      }
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <Card variant="stage" className="flex flex-col gap-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-title font-extrabold text-cream">
          {t('voiceClone.heading')}
        </h2>
        <Pill tone="marquee">{t('voiceClone.badge')}</Pill>
      </div>
      <p className="text-small text-cream-dim">{t('voiceClone.subtitle')}</p>

      {/* Quality Micro-Checklist */}
      <div className="flex flex-wrap gap-2">
        <span className="rounded-pill border border-ink-soft bg-ink px-3 py-1 text-micro font-bold text-cream">
          🤫 {t('voiceClone.tipQuiet')}
        </span>
        <span className="rounded-pill border border-ink-soft bg-ink px-3 py-1 text-micro font-bold text-cream">
          ⏱️ {t('voiceClone.tipPace')}
        </span>
        <span className="rounded-pill border border-ink-soft bg-ink px-3 py-1 text-micro font-bold text-cream">
          🎙️ {t('voiceClone.tipSingle')}
        </span>
      </div>

      {!configured && (
        <p
          role="status"
          className="rounded-md border-2 border-drama bg-ink p-3 text-small text-drama"
        >
          {t('voiceClone.unconfiguredNotice')}
        </p>
      )}
      {unauthorized && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border-2 border-marquee bg-ink p-3"
        >
          <p className="text-small text-marquee">{t('voiceClone.authRequiredNotice')}</p>
          <Button
            size="sm"
            variant="primary"
            onClick={() =>
              void signIn.social({
                provider: 'google',
                callbackURL: typeof window !== 'undefined' ? window.location.href : '/settings',
              })
            }
          >
            {t('voice.billing.signInGoogleCta')}
          </Button>
        </div>
      )}

      {/* Capture Mode Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist">
        {(
          [
            { id: 'record', label: t('voiceClone.tabRecord') },
            { id: 'upload', label: t('voiceClone.tabUpload') },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`min-h-11 rounded-pill border-2 px-4 py-2 font-display text-caption font-extrabold transition-colors ${
              tab === item.id
                ? 'border-ink bg-marquee text-ink shadow-offset-onair'
                : 'border-ink-soft bg-ink text-cream-dim hover:text-cream'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'record' ? (
        <div className="flex flex-col gap-3 rounded-card border-2 border-ink-soft bg-ink p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-display text-micro font-bold text-marquee">
              {t('voiceClone.scriptLabel')}
            </span>
            <button
              type="button"
              onClick={() => setScriptLang((prev) => (prev === 'th' ? 'en' : 'th'))}
              className="text-micro font-bold text-cream-dim underline hover:text-marquee"
            >
              {scriptLang === 'th'
                ? t('voiceClone.scriptToggleEn')
                : t('voiceClone.scriptToggleTh')}
            </button>
          </div>
          <p className="rounded-md border-l-3 border-marquee bg-ink-soft p-3 text-body leading-relaxed text-cream">
            “{scriptLang === 'th' ? t('voiceClone.scriptBodyTh') : t('voiceClone.scriptBodyEn')}”
          </p>

          <div className="flex flex-wrap items-center gap-3">
            {!isRecording ? (
              <Button variant="primary" size="md" onClick={() => void startRecording()}>
                {clip ? t('voiceClone.recordAgain') : t('voiceClone.recordStart')}
              </Button>
            ) : (
              <Button variant="danger" size="md" onClick={stopRecording}>
                {t('voiceClone.recordStop', { sec: elapsedSec })}
              </Button>
            )}
            {isRecording && (
              <div className="flex flex-1 items-center gap-2">
                <span className="text-micro font-bold text-cream-dim">
                  {t('voiceClone.micLevelLabel')}
                </span>
                <div className="h-3 flex-1 overflow-hidden rounded-pill bg-ink-soft">
                  <div
                    className="h-full bg-saved transition-all duration-fast"
                    style={{ width: `${Math.round(micLevel * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <label className="flex cursor-pointer flex-col gap-2 rounded-card border-2 border-dashed border-marquee bg-ink p-4 text-center">
          <span className="font-display text-label font-bold text-cream">
            {t('voiceClone.uploadLabel')}
          </span>
          <input
            type="file"
            accept="audio/*,.wav,.flac,.mp3,.m4a,.webm,.ogg"
            onChange={(e) => handleFilePick(e.target.files?.[0])}
            className="mx-auto text-small text-cream-dim"
          />
          {clip && (
            <span className="text-micro font-bold text-saved">
              {t('voiceClone.uploadSelected', {
                name: clip.filename,
                size: formatBytesCompact(clip.blob.size),
              })}
            </span>
          )}
        </label>
      )}

      {/* Instant Sample Playback + Quality Feedback */}
      {clip && (
        <div className="flex flex-col gap-2 rounded-card border-2 border-ink-soft bg-ink p-4">
          <p className="font-display text-micro font-bold text-cream-dim">
            {t('voiceClone.samplePreviewLabel')}
          </p>
          <audio controls src={clip.url} className="h-9 w-full">
            <track kind="captions" />
          </audio>
          {qualityTextKey && (
            <p
              className={`text-small font-bold ${
                quality === 'good'
                  ? 'text-saved'
                  : quality === 'too_long' || quality === 'too_large'
                    ? 'text-onair'
                    : 'text-drama'
              }`}
            >
              {t(qualityTextKey)}
            </p>
          )}
        </div>
      )}

      {/* Name + Mandatory Legal Consent Gate */}
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="font-display text-label font-extrabold text-cream">
            {t('voiceClone.nameLabel')}
          </span>
          <input
            type="text"
            maxLength={48}
            value={voiceName}
            placeholder={t('voiceClone.namePlaceholder')}
            onChange={(e) => setVoiceName(e.target.value)}
            className="min-h-11 rounded-md border-2 border-ink-soft bg-ink px-3 py-2 text-body text-cream placeholder:text-cream-dim focus-visible:border-marquee focus-visible:outline-none"
          />
        </label>

        <label className="flex cursor-pointer items-start gap-3 rounded-md border-2 border-ink-soft bg-ink p-3">
          <input
            type="checkbox"
            checked={consentChecked}
            onChange={(e) => setConsentChecked(e.target.checked)}
            className="mt-1 size-5 shrink-0 cursor-pointer accent-saved"
          />
          <span className="text-small text-cream">{t('voiceClone.consentLabel')}</span>
        </label>

        <p className="text-micro text-cream-dim">{t('voiceClone.deletePromise')}</p>

        {errorMsg && (
          <p
            role="alert"
            className="rounded-md border-2 border-onair bg-ink p-3 text-small font-bold text-onair"
          >
            {errorMsg}
          </p>
        )}

        {isSubmitting && (
          <div className="flex flex-col gap-1 rounded-md border-2 border-marquee bg-ink p-3 text-micro font-bold text-marquee">
            <span>1. {t('voiceClone.stepAnalyze')}</span>
            <span>2. {t('voiceClone.stepEmbed')}</span>
          </div>
        )}

        <Button variant="saved" size="lg" disabled={!canSubmit} onClick={() => void handleSubmit()}>
          {isSubmitting
            ? t('voiceClone.submitting')
            : t('voiceClone.submitCta', { cost: VOICE_CLONE_COST_COINS })}
        </Button>
      </div>

      <ClonedVoicesList
        voices={voices}
        onDelete={(id) => void handleDelete(id)}
        deletingId={deletingId}
      />
    </Card>
  )
}
