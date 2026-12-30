import type { AnswerChallenge, HeldItem, SandboxWidget, StoryDevice } from '@ep/contracts'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SandboxHost } from '../../stage/SandboxHost.tsx'
import { Button } from '../../ui/index.ts'

interface CountdownBarProps {
  seconds: number
  paused: boolean
  onExpire: () => void
}

/** Live pressure countdown bar for timed scenes (`timerSec`). */
export function CountdownBar({ seconds, paused, onExpire }: CountdownBarProps) {
  const [leftMs, setLeftMs] = useState(seconds * 1000)
  const remainingRef = useRef(seconds * 1000)

  useEffect(() => {
    const full = seconds * 1000
    remainingRef.current = full
    setLeftMs(full)
  }, [seconds])

  useEffect(() => {
    if (paused) return
    const started = performance.now()
    const initial = remainingRef.current
    let fired = false
    const id = setInterval(() => {
      const next = Math.max(0, initial - (performance.now() - started))
      remainingRef.current = next
      setLeftMs(next)
      if (next === 0 && !fired) {
        fired = true
        clearInterval(id)
        onExpire()
      }
    }, 100)
    return () => clearInterval(id)
  }, [paused, onExpire])

  const pct = Math.max(0, Math.min(100, (leftMs / (seconds * 1000)) * 100))
  const urgent = leftMs <= 4000
  return (
    <div
      role="timer"
      aria-live="off"
      className="flex w-full items-center gap-2 rounded-pill bg-ink/80 px-3 py-1.5 ring-1 ring-cream/20"
    >
      <div className="h-2 flex-1 overflow-hidden rounded-pill bg-cream/15">
        <div
          className={`h-full transition-[width] duration-100 ${urgent ? 'bg-onair' : 'bg-marquee'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span
        className={`font-display text-caption font-black tabular-nums ${urgent ? 'text-onair' : 'text-cream'}`}
      >
        {(leftMs / 1000).toFixed(1)}s
      </span>
    </div>
  )
}

interface ChallengePanelProps {
  challenge: AnswerChallenge
  evidence: readonly HeldItem[]
  widgets?: readonly SandboxWidget[] | undefined
  disabled: boolean
  onInput: (text: string, triesUsed: number) => void
  onSlider: (value: number) => void
  onEvidence: (itemId: string) => void
  onMinigame?: (outcome: 'great' | 'win' | 'lose', score?: number) => void
}

/** Renders the active non-choice challenge widget (`input`, `slider`, `evidence`, or `minigame`). */
export function ChallengePanel({
  challenge,
  evidence,
  widgets,
  disabled,
  onInput,
  onSlider,
  onEvidence,
  onMinigame,
}: ChallengePanelProps) {
  const { t } = useTranslation('solo')
  const [text, setText] = useState('')
  const [tries, setTries] = useState(0)
  const [sandboxFailed, setSandboxFailed] = useState(false)
  const [hitStopActive, setHitStopActive] = useState(false)
  const [emittedBanner, setEmittedBanner] = useState<string | null>(null)
  const [sliderVal, setSliderVal] = useState(() =>
    challenge.kind === 'slider' ? Math.round((challenge.min + challenge.max) / 2) : 0,
  )

  if (challenge.kind === 'input') {
    return (
      <form
        className="flex flex-col gap-2 rounded-card border-2 border-cream/20 bg-ink/80 p-3"
        onSubmit={(event) => {
          event.preventDefault()
          const trimmed = text.trim()
          if (!trimmed || disabled) return
          const nextTries = tries + 1
          setTries(nextTries)
          onInput(trimmed, nextTries)
        }}
      >
        {challenge.hint && <p className="text-caption text-cream-dim">{challenge.hint}</p>}
        <div className="flex gap-2">
          <input
            type="text"
            value={text}
            maxLength={80}
            disabled={disabled}
            placeholder={challenge.placeholder ?? t('interact.inputPlaceholder')}
            onChange={(event) => setText(event.target.value)}
            className="min-h-11 flex-1 rounded-pill border-2 border-cream/25 bg-ink px-4 text-body text-cream placeholder:text-cream-dim/70 focus:border-marquee focus:outline-none"
          />
          <Button type="submit" disabled={disabled || !text.trim()}>
            {t('interact.submit')}
          </Button>
        </div>
      </form>
    )
  }

  if (challenge.kind === 'slider') {
    return (
      <div className="flex flex-col gap-3 rounded-card border-2 border-cream/20 bg-ink/80 p-3.5">
        <div className="flex items-baseline justify-between">
          <span className="text-caption text-cream-dim">
            {challenge.min}
            {challenge.unit ? ` ${challenge.unit}` : ''}
          </span>
          <strong className="font-display text-title font-black text-marquee tabular-nums">
            {sliderVal}
            {challenge.unit ? ` ${challenge.unit}` : ''}
          </strong>
          <span className="text-caption text-cream-dim">
            {challenge.max}
            {challenge.unit ? ` ${challenge.unit}` : ''}
          </span>
        </div>
        <input
          type="range"
          min={challenge.min}
          max={challenge.max}
          step={challenge.step}
          value={sliderVal}
          disabled={disabled}
          onChange={(event) => setSliderVal(Number(event.target.value))}
          className="h-3 w-full cursor-pointer accent-marquee"
        />
        <Button disabled={disabled} onClick={() => onSlider(sliderVal)}>
          {t('interact.confirmValue')}
        </Button>
      </div>
    )
  }

  if (challenge.kind === 'evidence') {
    return (
      <div className="flex flex-col gap-2 rounded-card border-2 border-onair/40 bg-ink/85 p-3">
        <p className="font-display text-small font-bold text-marquee">
          {t('interact.pickEvidence')}
        </p>
        {evidence.length === 0 ? (
          <p className="text-small text-cream-dim">{t('interact.emptyEvidence')}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {evidence.map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant="secondary"
                disabled={disabled}
                onClick={() => onEvidence(item.id)}
              >
                {item.name}
              </Button>
            ))}
          </div>
        )}
      </div>
    )
  }

  if (challenge.kind === 'minigame') {
    const widget = widgets?.find((w) => w.id === challenge.widgetId)
    const lengthMs = (challenge.timerSec ?? 15) * 1000
    return (
      <div className="flex flex-col gap-2.5 rounded-card border-2 border-marquee/60 bg-ink/90 p-3 shadow-stage">
        <div className="flex items-center justify-between gap-2">
          <strong className="font-display text-small font-black text-marquee">
            {widget?.name ?? t('interact.minigameTitle')}
          </strong>
          {widget && !sandboxFailed && (
            <Button
              size="sm"
              variant="ghost"
              disabled={disabled}
              onClick={() => onMinigame?.('lose', 0)}
            >
              {t('interact.minigameFallbackLose')}
            </Button>
          )}
        </div>
        {widget && !sandboxFailed ? (
          <div
            className={`relative mx-auto aspect-video w-full max-w-2xl overflow-hidden rounded-md border-2 bg-ink transition-transform duration-75 ${
              hitStopActive ? 'scale-[1.015] border-onair brightness-125' : 'border-cream/20'
            }`}
          >
            {emittedBanner && (
              <div
                role="status"
                className="pointer-events-none absolute top-2 left-1/2 z-20 -translate-x-1/2 rounded-pill border border-marquee bg-ink/90 px-3 py-1 font-display text-caption font-black text-marquee shadow-stage"
              >
                {emittedBanner}
              </div>
            )}
            <SandboxHost
              mode="minigame"
              title={widget.name}
              code={widget.code}
              width={640}
              height={360}
              lengthMs={lengthMs}
              knobSpecs={widget.knobs}
              onEmit={(payload) => {
                if (!payload || typeof payload !== 'object') return
                const event = payload as {
                  hitStopMs?: unknown
                  toast?: unknown
                  meterDelta?: Record<string, unknown>
                }
                if (typeof event.hitStopMs === 'number' && event.hitStopMs > 0) {
                  setHitStopActive(true)
                  window.setTimeout(() => setHitStopActive(false), Math.min(180, event.hitStopMs))
                }
                if (typeof event.toast === 'string' && event.toast.trim()) {
                  setEmittedBanner(event.toast.trim().slice(0, 64))
                  window.setTimeout(() => setEmittedBanner(null), 1600)
                } else if (event.meterDelta && typeof event.meterDelta === 'object') {
                  const summary = Object.entries(event.meterDelta)
                    .filter(([, v]) => typeof v === 'number' && v !== 0)
                    .map(([k, v]) => `${k} ${(v as number) > 0 ? `+${v}` : v}`)
                    .join(' · ')
                  if (summary) {
                    setEmittedBanner(summary.slice(0, 64))
                    window.setTimeout(() => setEmittedBanner(null), 1600)
                  }
                }
              }}
              onFinish={(outcome, score) => {
                if (!disabled) onMinigame?.(outcome, score)
              }}
              onFallback={() => setSandboxFailed(true)}
              className="size-full"
            />
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-2 py-2">
            <Button disabled={disabled} onClick={() => onMinigame?.('win', 80)}>
              {t('interact.minigameFallbackWin')}
            </Button>
            <Button variant="secondary" disabled={disabled} onClick={() => onMinigame?.('lose', 0)}>
              {t('interact.minigameFallbackLose')}
            </Button>
          </div>
        )}
      </div>
    )
  }

  return null
}

interface DeviceViewerProps {
  device: StoryDevice
  meterValue?: number | undefined
  onActivate?: (() => void) | undefined
  onClose: () => void
}

/** Interactive viewer modal for built-in StoryDevice presets (`terminal`, `dossier`, `recorder`, `scanner`). */
export function DeviceViewer({ device, meterValue = 50, onActivate, onClose }: DeviceViewerProps) {
  const { t } = useTranslation('solo')
  const [pass, setPass] = useState('')
  const [unlocked, setUnlocked] = useState(device.kind !== 'terminal' || !device.lockCode)
  const [pageIdx, setPageIdx] = useState(0)
  const [freq, setFreq] = useState(88.5)

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/85 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[85dvh] w-full max-w-lg flex-col gap-3 overflow-y-auto rounded-card border-2 border-cream/25 bg-ink p-4 text-cream shadow-stage">
        <div className="flex items-center justify-between border-b border-cream/15 pb-2">
          <strong className="font-display text-title font-black text-marquee">
            {'title' in device ? device.title : device.data.owner}
          </strong>
          <Button size="sm" variant="ghost" onClick={onClose}>
            ✕
          </Button>
        </div>

        {device.kind === 'terminal' && (
          <div className="flex flex-col gap-3 font-mono text-small text-saved">
            {!unlocked && device.lockCode ? (
              <form
                className="flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (pass.trim().toLowerCase() === device.lockCode?.trim().toLowerCase()) {
                    setUnlocked(true)
                  }
                }}
              >
                {device.lockHint && <p className="text-cream-dim">HINT: {device.lockHint}</p>}
                <div className="flex gap-2">
                  <input
                    value={pass}
                    onChange={(event) => setPass(event.target.value)}
                    placeholder={t('interact.enterPasscode')}
                    className="min-h-10 flex-1 rounded border border-saved/50 bg-ink px-3 text-saved"
                  />
                  <Button type="submit" size="sm">
                    {t('interact.unlock')}
                  </Button>
                </div>
              </form>
            ) : (
              device.files.map((file) => (
                <div key={file.name} className="rounded border border-saved/30 bg-saved/5 p-2.5">
                  <div className="font-bold text-marquee">&gt; {file.name}</div>
                  <p className="mt-1 whitespace-pre-wrap text-cream">{file.body}</p>
                </div>
              ))
            )}
          </div>
        )}

        {device.kind === 'dossier' && (
          <div className="flex flex-col gap-3">
            {(() => {
              const page = device.pages[pageIdx] ?? device.pages[0]
              return page ? (
                <div className="rounded-card border border-cream/20 bg-cream/5 p-3">
                  <h3 className="font-display text-subtitle font-bold text-marquee">
                    {page.heading}
                  </h3>
                  <p className="mt-2 whitespace-pre-wrap text-body text-cream">{page.body}</p>
                  {page.highlight && (
                    <p className="mt-2 rounded bg-marquee/20 px-2 py-1 text-small font-bold text-marquee">
                      {page.highlight}
                    </p>
                  )}
                </div>
              ) : null
            })()}
            {device.pages.length > 1 && (
              <div className="flex items-center justify-between">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={pageIdx === 0}
                  onClick={() => setPageIdx((i) => Math.max(0, i - 1))}
                >
                  ←
                </Button>
                <span className="text-caption text-cream-dim">
                  {pageIdx + 1} / {device.pages.length}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={pageIdx >= device.pages.length - 1}
                  onClick={() => setPageIdx((i) => Math.min(device.pages.length - 1, i + 1))}
                >
                  →
                </Button>
              </div>
            )}
          </div>
        )}

        {device.kind === 'recorder' && (
          <div className="flex flex-col gap-3">
            {device.targetFreq !== undefined && (
              <div className="flex flex-col gap-1 rounded border border-cream/20 p-2.5">
                <div className="flex justify-between font-mono text-caption text-marquee">
                  <span>TUNER</span>
                  <span>{freq.toFixed(1)} MHz</span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={110}
                  step={0.5}
                  value={freq}
                  onChange={(event) => setFreq(Number(event.target.value))}
                  className="w-full accent-marquee"
                />
              </div>
            )}
            {device.clips.map((clip) => {
              const tuned =
                !clip.secret ||
                device.targetFreq === undefined ||
                Math.abs(freq - device.targetFreq) <= 1
              return (
                <div key={clip.label} className="rounded border border-cream/20 bg-cream/5 p-2.5">
                  <strong className="text-small text-marquee">{clip.label}</strong>
                  <p className="mt-1 text-small text-cream">
                    {tuned ? clip.transcript : t('interact.staticSignal')}
                  </p>
                </div>
              )
            })}
          </div>
        )}

        {device.kind === 'scanner' && (
          <div className="flex flex-col items-center gap-3 py-2">
            <div className="h-4 w-full overflow-hidden rounded-pill bg-cream/15">
              <div
                className="h-full bg-gradient-to-r from-saved via-marquee to-onair transition-[width] duration-300"
                style={{ width: `${Math.max(0, Math.min(100, meterValue))}%` }}
              />
            </div>
            <strong className="font-display text-title font-black text-marquee tabular-nums">
              {Math.round(meterValue)}% —{' '}
              {meterValue < 35
                ? device.labels.low
                : meterValue < 70
                  ? device.labels.mid
                  : device.labels.high}
            </strong>
          </div>
        )}

        {onActivate && (
          <div className="flex justify-end border-t border-cream/15 pt-2">
            <Button size="sm" onClick={onActivate}>
              {t('bag.activate')}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
