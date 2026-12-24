import type { StagedMove } from '@ep/contracts'
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Direction } from '../../stage/effects/direct.ts'
import { frameAt, retime, timeOf } from '../../stage/effects/moves.ts'
import { Slider } from '../../ui/Slider.tsx'
import { IconButton } from './LinesEditor.tsx'
import { useStudioContext } from './studioContext.ts'
import { Thumb } from './Thumb.tsx'
import type { Recording } from './useDragRecorder.ts'
import type { Mover } from './useMover.ts'

const LONGEST = 8
/** From the edge to where time begins: a button, a gap and half a handle. */
const INSET = 62

interface TimelineProps {
  mover: Mover
  direction: Direction
  /** Set while the line plays, for as long as it takes. */
  playingMs: number | null
  recording: Recording
  onPlay: () => void
  onRecord: () => void
}

/** The time of one line from left to right: whoever moves on a row of their own, and what else plays. */
export function Timeline({
  mover,
  direction,
  playingMs,
  recording,
  onPlay,
  onRecord,
}: TimelineProps) {
  const { t } = useTranslation('studio')
  const { story, spot, goTo } = useStudioContext()
  const { move, moves, ms, frame, frames, setMove } = mover
  const stops = move.keys.map(({ at }) => frameAt(at, frames))
  const before = stops.findLast((stop) => stop < frame)
  const after = stops.find((stop) => stop > frame)
  const rows = moves.some(({ who }) => who === move.who) ? moves : [...moves, move]
  const seconds = ((frame / frames) * ms) / 1000
  const { scroller, zoom, setZoom } = useTimeZoom(timeOf(frame, frames))
  const jump = (to: number | undefined) => to !== undefined && goTo({ frame: to })
  return (
    <section
      aria-label={t('moves.timeline')}
      className={`flex shrink-0 flex-col bg-ink px-3 pb-2 lg:max-h-[70%] ${spot.isWide ? 'lg:h-[45%]' : 'lg:h-(--dock)'}`}
    >
      <div className="flex items-center gap-1">
        <TextButton onClick={onPlay} isOn={false}>
          <span aria-hidden="true">▶</span> {t('moves.play')}
        </TextButton>
        <TextButton onClick={onRecord} isOn={recording !== 'off'}>
          <span aria-hidden="true" className="text-onair">
            ●
          </span>{' '}
          {t(recording === 'off' ? 'moves.record' : 'moves.stop')}
        </TextButton>
        <div className="ml-auto flex">
          <IconButton
            label={t('moves.keyBefore')}
            disabled={before === undefined}
            onClick={() => jump(before)}
          >
            ⇤
          </IconButton>
          <IconButton
            label={t('moves.keyAfter')}
            disabled={after === undefined}
            onClick={() => jump(after)}
          >
            ⇥
          </IconButton>
          <IconButton
            label={t('moves.farther')}
            disabled={zoom === 1}
            onClick={() => setZoom(zoom / 2)}
          >
            −
          </IconButton>
          <IconButton
            label={t('moves.closer')}
            disabled={zoom === LONGEST}
            onClick={() => setZoom(zoom * 2)}
          >
            +
          </IconButton>
          <IconButton
            label={t(spot.isWide ? 'moves.shrink' : 'moves.grow')}
            onClick={() => goTo({ isWide: !spot.isWide })}
          >
            ⤢
          </IconButton>
        </div>
      </div>
      {recording !== 'off' ? (
        <p role="status" className="flex min-h-15 items-center text-small text-cream">
          {t('moves.recordHint')}
        </p>
      ) : (
        <Slider
          label={t('moves.frame')}
          value={frame}
          max={frames}
          text={t('moves.frameOf', { frame, frames, seconds: seconds.toFixed(1) })}
          onChange={(next) => goTo({ frame: next })}
        />
      )}
      <div ref={scroller} className="min-h-0 flex-1 overflow-auto overscroll-contain">
        <div className="relative" style={{ width: `${zoom * 100}%` }}>
          <Ruler ms={ms} zoom={zoom} />
          {rows.map((row) => {
            const member = story.cast.find(({ id }) => id === row.who)
            const isChosen = row.who === move.who
            return (
              <Row
                key={row.who}
                isChosen={isChosen}
                head={
                  <button
                    type="button"
                    aria-label={member?.name}
                    aria-pressed={isChosen}
                    onClick={() => goTo({ mover: row.who })}
                    className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border-2 border-transparent focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee"
                  >
                    <Thumb id={member?.portrait ?? ''} />
                  </button>
                }
                tail={
                  <IconButton
                    label={t('moves.clear', { name: member?.name })}
                    disabled={!moves.includes(row)}
                    onClick={() => setMove(row.who, null)}
                  >
                    ✕
                  </IconButton>
                }
              >
                <Keys row={row} name={member?.name ?? ''} mover={mover} />
              </Row>
            )
          })}
          <Row
            head={
              <span className="w-11 shrink-0 text-center text-micro text-cream-dim">
                {t('direct.part.effects')}
              </span>
            }
            tail={<span className="w-11 shrink-0" />}
          >
            <EffectMarks effects={direction.effects} />
          </Row>
          {playingMs !== null && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-15.5 left-15.5 overflow-clip"
            >
              <div
                key={playingMs}
                style={{ animationDuration: `${playingMs}ms` }}
                className="h-full w-full animate-playhead border-marquee border-l-2"
              />
            </div>
          )}
          {playingMs === null && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-15.5 left-15.5"
            >
              <div
                style={{ left: `${timeOf(frame, frames) * 100}%` }}
                className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-marquee/70"
              />
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

/** How far time is stretched, with the chosen moment always in sight. */
function useTimeZoom(at: number) {
  const scroller = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  useEffect(() => {
    const box = scroller.current
    if (!box || zoom === 1) return
    const x = INSET + at * (box.scrollWidth - 2 * INSET)
    const isSeen = x > box.scrollLeft + INSET && x < box.scrollLeft + box.clientWidth - INSET
    if (!isSeen) box.scrollLeft = x - box.clientWidth / 2
  }, [at, zoom])
  return { scroller, zoom, setZoom }
}

const TICKS_AT_ONCE = 10

/** Seconds along the top, closer together the more there is room for. */
function Ruler({ ms, zoom }: { ms: number; zoom: number }) {
  const step = [100, 250, 500, 1000, 2000, 5000].find((n) => ms / n <= TICKS_AT_ONCE * zoom) ?? 5000
  const ticks = Array.from({ length: Math.floor(ms / step) + 1 }, (_, index) => index * step)
  return (
    <div aria-hidden="true" className="relative mx-15.5 h-5 text-micro text-cream-dim">
      {ticks.map((tick) => (
        <span
          key={tick}
          style={{ left: `${(tick / ms) * 100}%` }}
          className="absolute inset-y-0 border-cream/25 border-l pl-1 tabular-nums"
        >
          {tick / 1000}
        </span>
      ))}
    </div>
  )
}

function TextButton({
  isOn,
  onClick,
  children,
}: {
  isOn: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={onClick}
      className="min-h-11 cursor-pointer rounded-md px-3 font-display text-caption font-bold text-cream hover:bg-ink-soft focus-visible:outline-3 focus-visible:outline-cream aria-pressed:bg-ink-soft"
    >
      {children}
    </button>
  )
}

/** Lines up with the slider above: a button's width at both ends, and half its handle. */
function Row({
  head,
  tail,
  isChosen = false,
  children,
}: {
  head: ReactNode
  tail: ReactNode
  /** A phone shows only this row. */
  isChosen?: boolean
  children: ReactNode
}) {
  return (
    <div className={`flex items-center gap-1 ${isChosen ? '' : 'max-lg:hidden'}`}>
      <div className="sticky left-0 z-10 flex shrink-0 bg-ink">{head}</div>
      <div className="h-11 min-w-0 flex-1 rounded-md bg-ink-soft px-3.5">{children}</div>
      <div className="sticky right-0 z-10 flex shrink-0 bg-ink">{tail}</div>
    </div>
  )
}

interface Pull {
  move: StagedMove
  frame: number
  field: string
}

/** Tap a key to go there, drag it to another time, or tap between keys to look at that moment. */
function Keys({ row, name, mover }: { row: StagedMove; name: string; mover: Mover }) {
  const { t } = useTranslation('studio')
  const { goTo, frame, frames, setMove, move } = mover
  const track = useRef<HTMLDivElement>(null)
  const pull = useRef<Pull | null>(null)
  const frameUnder = ({ clientX }: PointerEvent) => {
    const { left, width } = track.current?.getBoundingClientRect() ?? { left: 0, width: 1 }
    return Math.min(frames, Math.max(0, Math.round(((clientX - left) / width) * frames)))
  }
  const take = (event: PointerEvent<HTMLDivElement>) => {
    const key = (event.target as HTMLElement).closest<HTMLElement>('[data-key]')?.dataset.key
    const at = key === undefined ? frameUnder(event) : Number(key)
    if (key !== undefined) {
      event.currentTarget.setPointerCapture(event.pointerId)
      pull.current = { move: row, frame: at, field: `pull-${event.timeStamp}` }
    }
    goTo({ mover: row.who, frame: at })
  }
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const held = pull.current
    if (!held) return
    const to = frameUnder(event)
    if (to === frame) return
    // Always from how it was, so a key that is only passed on the way stays.
    setMove(row.who, retime(held.move, held.frame, to, frames), held.field)
    goTo({ frame: to })
  }
  const letGo = () => {
    pull.current = null
  }
  return (
    <div
      onPointerDown={take}
      onPointerMove={drag}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      className="h-full touch-none"
    >
      <div ref={track} className="relative h-full">
        {row.keys.map(({ at }) => {
          const stop = frameAt(at, frames)
          return (
            <button
              key={at}
              type="button"
              data-key={stop}
              aria-label={t('moves.key', { name, frame: stop })}
              aria-pressed={row.who === move.who && stop === frame}
              onClick={() => goTo({ mover: row.who, frame: stop })}
              style={{ left: `${timeOf(stop, frames) * 100}%` }}
              className="group -translate-x-1/2 absolute inset-y-0 flex w-6 cursor-ew-resize items-center justify-center rounded-sm focus-visible:outline-3 focus-visible:outline-cream"
            >
              <span className="size-3.5 rotate-45 rounded-xs border-2 border-cream bg-ink group-aria-pressed:border-marquee group-aria-pressed:bg-marquee" />
            </button>
          )
        })}
      </div>
    </div>
  )
}

function EffectMarks({ effects }: Pick<Direction, 'effects'>) {
  const { t } = useTranslation('studio')
  const { goTo } = useStudioContext()
  const starts = [...new Set(effects.map(({ at = 0 }) => at))]
  return (
    <div className="relative h-full">
      {starts.map((start) => (
        <button
          key={start}
          type="button"
          onClick={() => goTo({ directing: 'effects' })}
          style={{ left: `${start * 100}%`, maxWidth: `${Math.max(20, (1 - start) * 100)}%` }}
          className="absolute inset-y-1 cursor-pointer truncate rounded-sm border-marquee border-l-3 bg-ink px-2 text-caption text-cream focus-visible:outline-3 focus-visible:outline-cream"
        >
          {effects
            .filter(({ at = 0 }) => at === start)
            .map(({ id }) => t(`effect.${id}`))
            .join(' · ')}
        </button>
      ))}
    </div>
  )
}
