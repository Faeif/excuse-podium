import type { AssetId } from '@ep/assets'
import {
  canExamine,
  canTake,
  givesLight,
  type HeldItem,
  held,
  isLyingThere,
  type PlacedThing,
  type SoloBeat,
  type SoloTurnResponse,
  type StageMood,
  type StageSoundId,
  type ThingAct,
  type ToolKind,
} from '@ep/contracts'
import { type CSSProperties, type PointerEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { type Cue, play, playSound } from '../../sfx/sfx.ts'
import { PlacePicture } from '../../stage/PlacePicture.tsx'
import { ItemPicture, THING_BOX, ThingPicture, thingStyle } from '../../stage/ThingPicture.tsx'
import { Button } from '../../ui/Button.tsx'
import { NoteCard } from './NoteCard.tsx'
import { DoorCard, HelperSays, isTurnedOn, useHum } from './PlaceParts.tsx'
import { FoundPhone } from './phone/FoundPhone.tsx'
import { PhoneOverlay } from './phone/PhoneFrame.tsx'
import { PhoneLock } from './phone/PhoneLock.tsx'

const HINT_MS = 2600
const ADVICE_MS = 7000
const DARK: readonly (StageMood | undefined)[] = ['night', 'dark']
/** What a tool sounds like when it works. */
const SOUND: Record<ToolKind, Cue> = {
  light: 'sparkle',
  uv: 'riser',
  look: 'sparkle',
  dust: 'whoosh',
  open: 'sting',
  force: 'boom',
  listen: 'riser',
  spirit: 'heartbeat',
}
/** What it sounds like to find out this way. */
const HEARD: Record<ThingAct, StageSoundId> = {
  look: 'magic',
  read: 'typing',
  listen: 'static',
  smell: 'wind',
  touch: 'coin',
  open: 'door',
  watch: 'static',
  dig: 'steps',
}
/** Tools that show what is there wherever they point. */
const BEAMS: Partial<Record<ToolKind, string>> = {
  light: 'var(--color-cream-warm)',
  uv: 'var(--color-drama)',
  look: 'var(--color-cream)',
  spirit: 'var(--color-saved)',
}

export const lookableIn = (place: SoloBeat['place'] | undefined) =>
  (place?.things ?? []).filter(canExamine)
/** Nothing is left to find out about it. */
export const isDone = (thing: PlacedThing, found: readonly string[]) =>
  (!canTake(thing) || found.includes(thing.id)) &&
  (!thing.hidden || found.includes(thing.hidden.gives))

export interface Helper {
  name: string
  portrait: string
}

interface SearchPlaceProps {
  place: SoloBeat['place']
  mood: StageMood | undefined
  found: readonly string[]
  phones: SoloTurnResponse['phones']
  /** What may be hidden around here. */
  items: SoloTurnResponse['items']
  /** Everything the player carries. */
  bag: readonly HeldItem[]
  /** Whom they can call when they are stuck. */
  helper?: Helper | undefined
  /** Leaves through a door. Without it all doors stay shut for now. */
  onOpenDoor?: ((thing: string) => void) | undefined
  /** Already in hand when the player starts looking. */
  startWith?: string | undefined
  onFind: (id: string) => void
  onClose: () => void
}

/** The place without anybody in the way: look around, tap what seems odd, use what you carry. */
export function SearchPlace({
  place,
  mood,
  found,
  phones,
  items = [],
  bag,
  helper,
  onOpenDoor,
  startWith,
  onFind,
  onClose,
}: SearchPlaceProps) {
  const { t } = useTranslation('solo')
  const dialog = useRef<HTMLDialogElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const room = useRef<HTMLDivElement>(null)
  const [looking, setLooking] = useState<PlacedThing | null>(null)
  const [got, setGot] = useState<HeldItem | null>(null)
  const [hint, setHint] = useState<string | null>(null)
  const tools = bag.filter(({ tool }) => tool)
  const [inHand, setInHand] = useState(
    startWith ?? (place.dark ? tools.find(givesLight)?.id : undefined),
  )
  /** What was switched since the player came in. */
  const [flipped, setFlipped] = useState<readonly string[]>([])
  const [advice, setAdvice] = useState<string | null>(null)
  const [nothing, setNothing] = useState(false)
  const things = lookableIn(place)
  const isHere = (thing: PlacedThing) => isLyingThere({ clues: found, flags: [] }, thing)
  const isOn = (thing: PlacedThing) => isTurnedOn(thing, found, flipped)
  const isLit = things.some((thing) => thing.turnsOn?.lights && isOn(thing))
  const tool = tools.find(({ id }) => id === inHand)
  const beam = tool?.tool && BEAMS[tool.tool.kind]
  const isDark = (DARK.includes(mood) || place.dark === true) && !isLit
  const isBlind = place.dark === true && !isLit && !(tool && givesLight(tool))
  // Small things lie on top, so that a big one never keeps a finger from them.
  const inSight = (isBlind ? things.filter(givesLight) : things).toSorted((a, b) => b.size - a.size)
  const toFind = things.filter((thing) => canTake(thing) || thing.hidden)
  const left = toFind.filter((thing) => !isDone(thing, found))
  useHum(things.flatMap((thing) => (isOn(thing) ? (thing.turnsOn?.sound ?? []) : [])))

  useEffect(() => {
    dialog.current?.showModal()
    // A tall screen only shows a part of the place, so begin in the middle of it.
    const box = view.current
    if (box) box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2
  }, [])
  useEffect(() => {
    if (!hint) return
    const timer = setTimeout(() => setHint(null), HINT_MS)
    return () => clearTimeout(timer)
  }, [hint])
  useEffect(() => {
    if (!nothing) return
    const timer = setTimeout(() => setNothing(false), HINT_MS)
    return () => clearTimeout(timer)
  }, [nothing])
  useEffect(() => {
    if (!advice) return
    const timer = setTimeout(() => setAdvice(null), ADVICE_MS)
    return () => clearTimeout(timer)
  }, [advice])

  const phone = looking && phones?.[looking.id]
  const isClosed = (thing: PlacedThing) => thing.hidden && !found.includes(thing.hidden.gives)
  const reveal = ({ hidden }: PlacedThing, kind?: ToolKind) => {
    const item = items.find(({ id }) => id === hidden?.gives)
    if (!item) return
    play(kind ? SOUND[kind] : 'sparkle')
    onFind(item.id)
    setLooking(null)
    setGot(item)
  }
  const tryTool = (thing: PlacedThing, using: HeldItem) => {
    if (isClosed(thing) && thing.hidden?.with === using.id) return reveal(thing, using.tool?.kind)
    play('boing')
    setNothing(true)
  }
  const flip = (thing: PlacedThing) => {
    const wasOn = isOn(thing)
    const isFirst = !found.includes(thing.id)
    playSound({ id: 'plop' })
    // A lamp that was found burns until somebody turns it off again.
    if (!(isFirst && thing.turnsOn?.lights))
      setFlipped((now) =>
        now.includes(thing.id) ? now.filter((id) => id !== thing.id) : [...now, thing.id],
      )
    if (isFirst) onFind(thing.id)
    if (!wasOn && thing.note) setLooking(thing)
  }
  const lookAt = (thing: PlacedThing) => {
    if (thing.door) {
      playSound({ id: 'knock', power: 'soft' })
      return setLooking(thing)
    }
    if (thing.turnsOn && !tool) return flip(thing)
    if (tool && isClosed(thing) && thing.hidden?.with === tool.id)
      return reveal(thing, tool.tool?.kind)
    if (tool && isDone(thing, found)) return tryTool(thing, tool)
    const isNew = canTake(thing) && !found.includes(thing.id)
    if (isNew && thing.act) playSound({ id: HEARD[thing.act], power: 'soft' })
    else play(isNew ? 'sparkle' : 'tap')
    // What is behind a code is only found by whoever gets past it.
    if (isNew && !phones?.[thing.id]?.lock) onFind(thing.id)
    setLooking(thing)
  }
  const giveHint = () => {
    const next = left.find((thing) => inSight.includes(thing)) ?? things.find(({ door }) => door)
    if (!next) return
    if (helper) {
      playSound({ id: 'ring', power: 'soft' })
      setAdvice(next.tip || t('search.advice'))
    } else play('whoosh')
    setHint(next.id)
    view.current
      ?.querySelector(`[data-look="${next.id}"]`)
      ?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }
  const pointLight = ({ clientX, clientY, currentTarget }: PointerEvent<HTMLElement>) => {
    currentTarget.style.setProperty('--light-x', `${clientX}px`)
    currentTarget.style.setProperty('--light-y', `${clientY}px`)
    // The dark moves along with the picture, so its middle is counted from the picture's edge.
    const edge = room.current?.getBoundingClientRect().left ?? 0
    currentTarget.style.setProperty('--room-x', `${clientX - edge}px`)
  }
  return (
    <dialog
      ref={dialog}
      aria-label={t('search.title', { place: place.name })}
      onCancel={(event) => {
        if (!looking && !got) return
        event.preventDefault()
        setLooking(null)
        setGot(null)
      }}
      onClose={onClose}
      onPointerMove={pointLight}
      onPointerDown={pointLight}
      className="m-0 h-dvh max-h-none w-dvw max-w-none overflow-hidden bg-ink text-cream"
    >
      <div ref={view} className="h-full overflow-x-auto overflow-y-hidden overscroll-contain">
        <div
          ref={room}
          className="@container-size relative h-full w-[max(100dvw,150dvh)] overflow-hidden"
        >
          <PlacePicture
            backdrop={place.backdrop as AssetId}
            things={place.things?.filter(isHere)}
          />
          {isBlind && (
            <div
              aria-hidden="true"
              data-blind
              className="pointer-events-none absolute inset-0 bg-radial-[circle_min(30vw,9rem)_at_var(--room-x,50%)_var(--light-y,60%)] from-ink/70 to-ink/97"
            />
          )}
          <div className="absolute top-1/2 left-1/2 h-[max(100cqh,66.67cqw)] w-[max(100cqw,150cqh)] -translate-1/2">
            {inSight.filter(isHere).map((thing) => {
              const isFound = !thing.door && isDone(thing, found)
              const verb = verbOf(thing, isOn(thing))
              const secret = beam && isClosed(thing) && thing.hidden?.with === inHand
              const hiddenItem = secret && items.find(({ id }) => id === thing.hidden?.gives)
              return (
                <button
                  key={thing.id}
                  type="button"
                  data-look={thing.id}
                  aria-label={
                    thing.door || isFound || found.includes(thing.id)
                      ? `${thing.name}${thing.door || thing.turnsOn ? ` · ${t(`verb.${verb ?? 'look'}`)}` : ''}`
                      : verb
                        ? `${t('search.something')} · ${t(`verb.${verb}`)}`
                        : t('search.something')
                  }
                  onClick={() => lookAt(thing)}
                  style={{ ...thingStyle(thing), aspectRatio: 1 }}
                  className={`${THING_BOX} min-h-11 min-w-11 cursor-pointer rounded-card border-2 transition-colors duration-fast hover:border-marquee/70 focus-visible:outline-3 focus-visible:outline-marquee ${hint === thing.id ? 'border-marquee motion-safe:animate-pulse' : 'border-transparent'}`}
                >
                  {hiddenItem && (
                    <span
                      aria-hidden="true"
                      data-glows
                      className="flex size-full justify-center drop-shadow-lg drop-shadow-marquee motion-safe:animate-pulse"
                    >
                      <ThingPicture thing={{ asset: hiddenItem.asset, flat: true }} />
                    </span>
                  )}
                  {isOn(thing) && (
                    <span
                      aria-hidden="true"
                      data-on
                      className={`pointer-events-none absolute -inset-1/2 -z-10 rounded-pill bg-radial from-marquee/45 to-transparent to-70% ${thing.turnsOn?.lights ? 'scale-150' : 'motion-safe:animate-pulse'}`}
                    />
                  )}
                  {verb && (!isFound || thing.turnsOn) && (
                    <span className="absolute top-full left-1/2 mt-1 -translate-x-1/2 rounded-pill border-2 border-ink bg-cream px-2 py-0.5 font-display text-caption font-black whitespace-nowrap text-ink">
                      {t(`verb.${verb}`)}
                    </span>
                  )}
                  {isFound && !thing.turnsOn && (
                    <span className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-pill border-2 border-ink bg-saved font-display text-caption font-black text-ink">
                      ✓
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>
      {beam && (
        <div
          aria-hidden="true"
          data-beam={tool?.tool?.kind}
          style={{ '--beam': beam } as CSSProperties}
          className={`pointer-events-none fixed inset-0 bg-radial-[circle_min(28vw,12rem)_at_var(--light-x,50vw)_var(--light-y,50vh)] from-(--beam)/45 via-(--beam)/12 via-70% ${isDark && place.dark ? 'to-ink/94' : 'to-ink/62'}`}
        />
      )}
      {isDark && !beam && !isBlind && (
        <div
          aria-hidden="true"
          data-torch
          className={`pointer-events-none fixed inset-0 bg-radial-[circle_min(34vw,15rem)_at_var(--light-x,50vw)_var(--light-y,50vh)] from-transparent from-35% to-ink/88`}
        />
      )}
      <header className="pointer-events-none fixed inset-x-0 top-0 flex items-start justify-between gap-2 bg-gradient-to-b from-ink/85 to-transparent p-3 pb-10">
        <div>
          <h2 className="font-display text-title font-black">{keepThaiWords(place.name)}</h2>
          {toFind.length > 0 && (
            <p role="status" className="font-display text-label font-bold text-marquee">
              {t(left.length > 0 ? 'search.count' : 'search.all', {
                found: toFind.length - left.length,
                total: toFind.length,
              })}
            </p>
          )}
        </div>
        <Button
          size="sm"
          variant="secondary"
          className="pointer-events-auto"
          onClick={() => dialog.current?.close()}
        >
          {t('search.back')}
        </Button>
      </header>
      {!looking && !got && (
        <footer className="pointer-events-none fixed inset-x-0 bottom-0 flex flex-col items-center gap-2 bg-gradient-to-t from-ink/85 to-transparent p-3 pt-10 text-center">
          {helper && advice && <HelperSays helper={helper} say={advice} />}
          <p role="status" className="text-small text-cream">
            {nothing && t('tool.nothing')}
            {!nothing &&
              tool &&
              keepThaiWords(tool.tool?.how || t(`tool.${tool.tool?.kind ?? 'look'}`))}
            {!nothing &&
              !tool &&
              t(isBlind ? 'search.tooDark' : isDark ? 'search.howDark' : 'search.how')}
          </p>
          <div className="flex max-w-full items-center gap-2">
            {tools.length > 0 && <ToolBelt tools={tools} inHand={inHand} onTake={setInHand} />}
            {(left.length > 0 || things.some(({ door }) => door)) && (
              <Button size="sm" variant="ghost" className="pointer-events-auto" onClick={giveHint}>
                {helper ? t('search.call', { name: helper.name }) : t('search.hint')}
              </Button>
            )}
          </div>
        </footer>
      )}
      {got && <NoteCard key={got.id} thing={got} isNew onClose={() => setGot(null)} />}
      {looking?.door && (
        <DoorCard
          thing={looking}
          door={looking.door}
          bag={bag}
          onOpen={
            onOpenDoor &&
            (() => {
              onOpenDoor(looking.id)
              dialog.current?.close()
            })
          }
          onClose={() => setLooking(null)}
        />
      )}
      {looking && !phone && !looking.door && (
        <NoteCard
          thing={held(plain(looking))}
          onClose={() => setLooking(null)}
          {...(isClosed(looking) && !canTake(looking) && { back: t('search.goOn') })}
        >
          {isClosed(looking) && (
            <Closed
              thing={looking}
              tools={tools}
              nothing={nothing}
              onOpen={() => reveal(looking)}
              onTry={(using) => tryTool(looking, using)}
            />
          )}
        </NoteCard>
      )}
      {looking && phone && (
        <PhoneOverlay label={looking.name} onClose={() => setLooking(null)}>
          <FoundPhone
            phone={phone}
            wallpaper={place.backdrop}
            isOpen={found.includes(looking.id)}
            onOpened={() => onFind(looking.id)}
          />
        </PhoneOverlay>
      )}
    </dialog>
  )
}

/** What tapping it does, in a word. */
const verbOf = ({ door, turnsOn, act }: PlacedThing, isOn: boolean) => {
  if (door) return 'door'
  if (turnsOn) return isOn ? 'off' : 'on'
  return act
}

export const plain = ({
  x,
  y,
  size,
  turn,
  flip,
  flat,
  act,
  hidden,
  door,
  turnsOn,
  tip,
  ...item
}: PlacedThing) => item

function ToolBelt({
  tools,
  inHand,
  onTake,
}: {
  tools: readonly HeldItem[]
  inHand: string | undefined
  onTake: (id: string | undefined) => void
}) {
  const { t } = useTranslation('solo')
  return (
    <fieldset className="pointer-events-auto flex min-w-0 gap-2 overflow-x-auto rounded-card border-2 border-cream/25 bg-ink/85 p-1.5">
      <legend className="sr-only">{t('tool.belt')}</legend>
      {tools.map(({ id, name, asset }) => (
        <button
          key={id}
          type="button"
          aria-label={name}
          aria-pressed={id === inHand}
          onClick={() => {
            play('tap')
            onTake(id === inHand ? undefined : id)
          }}
          className="flex size-14 shrink-0 cursor-pointer items-center justify-center rounded-md border-2 border-transparent bg-linear-to-b from-cream to-cream-warm p-1 transition-transform hover:border-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:-translate-y-1 aria-pressed:border-marquee aria-pressed:ring-3 aria-pressed:ring-marquee/50"
        >
          <ItemPicture asset={asset} />
        </button>
      ))}
    </fieldset>
  )
}

/** There is more to this thing: a lock, or something the right tool would show. */
function Closed({
  thing: { hidden },
  tools,
  nothing,
  onOpen,
  onTry,
}: {
  thing: PlacedThing
  tools: readonly HeldItem[]
  nothing: boolean
  onOpen: () => void
  onTry: (tool: HeldItem) => void
}) {
  const { t } = useTranslation('solo')
  if (!hidden) return null
  if (hidden.code) {
    return (
      <div className="flex h-96 w-full max-w-72 flex-col rounded-card border-3 border-cream/20 bg-linear-to-b from-muted to-ink-soft p-2">
        <PhoneLock lock={{ code: hidden.code, hint: hidden.hint }} onOpen={onOpen} />
      </div>
    )
  }
  if (!hidden.with) return <Button onClick={onOpen}>{t('tool.lookCloser')}</Button>
  return (
    <div className="flex w-full flex-col items-center gap-2 rounded-card border-2 border-dashed border-marquee/60 p-3 text-center">
      <p role="status" className="text-body">
        {nothing ? t('tool.nothing') : keepThaiWords(hidden.hint || t('tool.more'))}
      </p>
      {tools.length === 0 && <p className="text-small text-cream-dim">{t('tool.none')}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        {tools.map((tool) => (
          <Button key={tool.id} size="sm" onClick={() => onTry(tool)}>
            {t('tool.try', { name: tool.name })}
          </Button>
        ))}
      </div>
    </div>
  )
}
