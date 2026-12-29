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
  width = 360,
  height = 420,
  lengthMs = 0,
  knobs,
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

  const callbacksRef = useRef({ onFinish, onEmit, onFallback })
  callbacksRef.current = { onFinish, onEmit, onFallback }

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
            knobs: knobs ?? {},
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
  }, [mode, title, code, width, height, lengthMs, knobs, reducedMotion, tripped])

  useEffect(() => {
    if (!liveState || tripped) return
    iframeRef.current?.contentWindow?.postMessage({ kind: 'state', state: liveState }, '*')
  }, [liveState, tripped])

  if (tripped) return null
  return <div ref={holderRef} className={`relative overflow-clip ${className}`} />
}
