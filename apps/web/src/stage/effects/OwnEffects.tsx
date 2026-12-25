import type { OwnEffect, SoloBeat } from '@ep/contracts'
import { type RefObject, useEffect, useRef } from 'react'
import { STAGE_PART } from './useStageEffects.ts'

const BOX_URL = '/effect-box.html'
const SHORTEST_MS = 1500
/** Enough for a sharp picture without filling the memory of a phone. */
const MOST_PIXELS = 1600

/** Why each effect stopped early, by its id; nothing when it played to its end. */
export type EffectEnd = (id: string, why: string | undefined) => void

interface OwnEffectsProps {
  stage: RefObject<HTMLElement | null>
  effects: readonly OwnEffect[] | undefined
  /** Another line starts them again; without one nothing plays. */
  line: Pick<SoloBeat, 'stage'> | undefined
  run: unknown
  lineMs: number
  onEnd?: EffectEnd
}

/** Plays effects that people wrote for this story, each alone in a box it cannot get out of. */
export function OwnEffects({ stage, effects = [], line, run, lineMs, onEnd }: OwnEffectsProps) {
  const playing = (line?.stage?.own ?? []).flatMap(({ id, at = 0 }) => {
    const effect = effects.find((one) => one.id === id)
    return effect ? [{ effect, at }] : []
  })
  return playing.map(({ effect, at }) => (
    <EffectBox
      key={effect.id}
      stage={stage}
      effect={effect}
      run={run}
      waitMs={at * lineMs}
      ms={Math.max(SHORTEST_MS, (1 - at) * lineMs)}
      onEnd={onEnd}
    />
  ))
}

interface EffectBoxProps extends Pick<OwnEffectsProps, 'stage' | 'run' | 'onEnd'> {
  effect: OwnEffect
  waitMs: number
  ms: number
}

function EffectBox({ stage, effect, run, waitMs, ms, onEnd }: EffectBoxProps) {
  const holder = useRef<HTMLDivElement>(null)
  // What is played is decided when the line starts; a voice that turns up late must not start it again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    const parts = { stage: stage.current, holder: holder.current }
    if (!parts.stage || !parts.holder) return
    return playInBox(parts.stage, parts.holder, { effect, waitMs, ms, onEnd })
  }, [run, effect.code])
  return (
    <div
      ref={holder}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-1 overflow-clip"
    />
  )
}

function playInBox(
  stage: HTMLElement,
  holder: HTMLElement,
  { effect, waitMs, ms, onEnd }: Omit<EffectBoxProps, 'stage' | 'run'>,
): () => void {
  const box = document.createElement('iframe')
  box.src = BOX_URL
  // Without `allow-same-origin` the box counts as a stranger: no cookies, no storage, no page.
  box.sandbox.add('allow-scripts')
  box.title = effect.name
  box.tabIndex = -1
  box.className = 'pointer-events-none size-full border-0'
  // Browsers paint a box white when its colour scheme is not that of the page.
  box.style.colorScheme = 'light'
  const startsAt = performance.now() + waitMs
  let timer: ReturnType<typeof setTimeout> | undefined
  const send = (message: object, pictures: Transferable[] = []) =>
    box.contentWindow?.postMessage(message, '*', pictures)
  const start = async () => {
    const { pictures, ...seen } = await lookAt(stage)
    const knobs = Object.fromEntries(effect.knobs.map(({ id, value }) => [id, value]))
    send({ kind: 'play', stage: { ...seen, code: effect.code, length: ms, knobs } }, pictures)
  }
  const onMessage = ({ source, data }: MessageEvent) => {
    if (source !== box.contentWindow) return
    if (data?.kind === 'ready')
      timer = setTimeout(() => void start(), Math.max(0, startsAt - performance.now()))
    if (data?.kind === 'end')
      onEnd?.(effect.id, typeof data.why === 'string' ? data.why : undefined)
  }
  const onTap = ({ clientX, clientY }: PointerEvent) => {
    const { left, top } = stage.getBoundingClientRect()
    send({ kind: 'tap', tap: { x: clientX - left, y: clientY - top } })
  }
  window.addEventListener('message', onMessage)
  stage.addEventListener('pointerdown', onTap)
  holder.append(box)
  return () => {
    clearTimeout(timer)
    window.removeEventListener('message', onMessage)
    stage.removeEventListener('pointerdown', onTap)
    box.remove()
  }
}

/** What an effect may see of the stage: its size, whoever speaks, and the picture of the place. */
async function lookAt(stage: HTMLElement) {
  const { width, height, left, top } = stage.getBoundingClientRect()
  const ratio = Math.min(devicePixelRatio, 2, MOST_PIXELS / Math.max(width, height))
  const actor = stage.querySelector<HTMLImageElement>(`${STAGE_PART.speaker} img`)
  const picture = stage.querySelector<HTMLImageElement>(`${STAGE_PART.picture} img`)
  const [speaker, place] = await Promise.all([copyOf(actor), copyOf(picture)])
  const box = actor && speaker && drawnBox(actor)
  return {
    width,
    height,
    ratio,
    speaker: box ? { ...box, x: box.x - left, y: box.y - top, image: speaker } : null,
    place: place && { image: place },
    pictures: [speaker, place].filter((image) => image !== null),
  }
}

/** A picture that has not arrived yet is left out instead of waited for. */
const copyOf = async (image: HTMLImageElement | null): Promise<ImageBitmap | null> =>
  image?.complete && image.naturalWidth > 0 ? createImageBitmap(image).catch(() => null) : null

/** Characters stand on the lower edge of a box that is often wider than they are. */
function drawnBox(image: HTMLImageElement) {
  const box = image.getBoundingClientRect()
  const scale = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight)
  const [width, height] = [image.naturalWidth * scale, image.naturalHeight * scale]
  return { x: box.left + (box.width - width) / 2, y: box.bottom - height, width, height }
}
