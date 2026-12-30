import type { SandboxKnob } from '@ep/contracts'
import { useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

export type SandboxMode = 'actor' | 'effect' | 'minigame' | 'device'

interface SandboxHostProps {
  mode: SandboxMode
  title: string
  code: string
  width?: number
  height?: number
  lengthMs?: number
  knobs?: Record<string, number>
  /** Optional interactive knob definitions rendered as a live slider bar below the canvas (great for math/science/physics/combat sandboxes). */
  knobSpecs?: readonly SandboxKnob[] | undefined
  liveState?: {
    mouth?: number
    pose?: string
    speaking?: boolean
    prop?: string
    meters?: Record<string, number>
    clues?: string[]
  }
  onFinish?: (outcome: 'great' | 'win' | 'lose', score: number) => void
  onEmit?: (result: unknown) => void
  onFallback?: (why: string) => void
  className?: string
}

const SANDBOX_URL = '/sandbox-box.html'
const MAX_CRASHES = 2

/**
 * Isolated host for `sandbox-box.html` (no `allow-same-origin`, strict CSP, 400ms watchdog).
 * Pauses automatically via IntersectionObserver when scrolled off-screen and trips a circuit breaker
 * after 2 crashes so broken custom code never freezes or stalls a game.
 */
export function SandboxHost({
  mode,
  title,
  code,
  width = 640,
  height = 360,
  lengthMs = 0,
  knobs,
  knobSpecs,
  liveState,
  onFinish,
  onEmit,
  onFallback,
  className = '',
}: SandboxHostProps) {
  const reducedMotion = useReducedMotion()
  const holderRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const crashesRef = useRef(0)
  const [tripped, setTripped] = useState(false)
  const [knobValues, setKnobValues] = useState<Record<string, number>>(() => ({
    ...(knobSpecs ? Object.fromEntries(knobSpecs.map((k) => [k.id, k.value])) : {}),
    ...(knobs ?? {}),
  }))
  const knobsRef = useRef(knobValues)
  knobsRef.current = knobValues

  const callbacksRef = useRef({ onFinish, onEmit, onFallback })
  callbacksRef.current = { onFinish, onEmit, onFallback }

  useEffect(() => {
    if (!knobSpecs && !knobs) return
    setKnobValues({
      ...(knobSpecs ? Object.fromEntries(knobSpecs.map((k) => [k.id, k.value])) : {}),
      ...(knobs ?? {}),
    })
  }, [knobSpecs, knobs])

  useEffect(() => {
    if (tripped) return
    const holder = holderRef.current
    if (!holder) return

    const iframe = document.createElement('iframe')
    iframe.src = SANDBOX_URL
    iframe.sandbox.add('allow-scripts')
    iframe.title = title
    iframe.className = 'size-full border-0'
    iframe.style.colorScheme = 'light'
    iframeRef.current = iframe

    const onMessage = ({ source, data }: MessageEvent) => {
      if (source !== iframe.contentWindow || !data || typeof data !== 'object') return
      if (data.kind === 'ready') {
        iframe.contentWindow?.postMessage(
          {
            kind: 'boot',
            mode,
            code,
            width,
            height,
            length: lengthMs,
            knobs: knobsRef.current,
          },
          '*',
        )
        if (reducedMotion) {
          iframe.contentWindow?.postMessage({ kind: 'pause', paused: true }, '*')
        }
      } else if (data.kind === 'finish') {
        const outcome =
          data.outcome === 'great' || data.outcome === 'win' ? data.outcome : ('lose' as const)
        callbacksRef.current.onFinish?.(outcome, Number(data.score) || 0)
      } else if (data.kind === 'emit') {
        callbacksRef.current.onEmit?.(data.result)
      } else if (data.kind === 'end' && typeof data.why === 'string') {
        crashesRef.current += 1
        if (crashesRef.current >= MAX_CRASHES) {
          setTripped(true)
          callbacksRef.current.onFallback?.(data.why)
        }
      }
    }

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(([entry]) => {
            const visible = entry?.isIntersecting ?? true
            iframe.contentWindow?.postMessage(
              { kind: 'pause', paused: !visible || Boolean(reducedMotion) },
              '*',
            )
          })
        : null

    window.addEventListener('message', onMessage)
    holder.append(iframe)
    observer?.observe(holder)

    return () => {
      observer?.disconnect()
      window.removeEventListener('message', onMessage)
      iframe.remove()
      iframeRef.current = null
    }
  }, [mode, title, code, width, height, lengthMs, reducedMotion, tripped])

  useEffect(() => {
    if (tripped) return
    iframeRef.current?.contentWindow?.postMessage({ kind: 'knobs', knobs: knobValues }, '*')
  }, [knobValues, tripped])

  useEffect(() => {
    if (tripped || (mode !== 'minigame' && mode !== 'device')) return
    const pressed: Record<string, boolean> = {}
    const sync = () =>
      iframeRef.current?.contentWindow?.postMessage({ kind: 'keys', keys: { ...pressed } }, '*')
    const onDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      pressed[e.code] = true
      if (e.key) pressed[e.key.toLowerCase()] = true
      sync()
    }
    const onUp = (e: KeyboardEvent) => {
      delete pressed[e.code]
      if (e.key) delete pressed[e.key.toLowerCase()]
      sync()
    }
    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    return () => {
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
    }
  }, [mode, tripped])

  useEffect(() => {
    if (!liveState || tripped) return
    iframeRef.current?.contentWindow?.postMessage({ kind: 'state', state: liveState }, '*')
  }, [liveState, tripped])

  if (tripped) return null
  const hasSliders = Boolean(
    knobSpecs && knobSpecs.length > 0 && (mode === 'minigame' || mode === 'device'),
  )
  return (
    <div className={`flex flex-col overflow-clip ${className}`}>
      <div ref={holderRef} className="relative min-h-0 flex-1 overflow-clip" />
      {hasSliders && knobSpecs && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-cream/15 bg-ink/95 px-3 py-2 sm:grid-cols-3">
          {knobSpecs.map((k) => {
            const val = knobValues[k.id] ?? k.value
            const step = Math.max(0.01, (k.max - k.min) / 100)
            return (
              <label key={k.id} className="flex flex-col gap-0.5 text-caption text-cream-dim">
                <span className="flex items-center justify-between gap-1 font-semibold">
                  <span className="truncate">{k.label}</span>
                  <span className="font-mono text-marquee tabular-nums">
                    {Number.isInteger(val) ? val : val.toFixed(1)}
                  </span>
                </span>
                <input
                  type="range"
                  min={k.min}
                  max={k.max}
                  step={step}
                  value={val}
                  onChange={(e) =>
                    setKnobValues((prev) => ({ ...prev, [k.id]: Number(e.target.value) }))
                  }
                  className="h-1.5 w-full cursor-pointer accent-marquee"
                />
              </label>
            )
          })}
        </div>
      )}
    </div>
  )
}
