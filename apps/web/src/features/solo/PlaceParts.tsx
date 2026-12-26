import type { Door, HeldItem, PlacedThing, StageSoundId } from '@ep/contracts'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { playSound } from '../../sfx/sfx.ts'
import { ItemPicture } from '../../stage/ThingPicture.tsx'
import { Button } from '../../ui/Button.tsx'
import { NoteCard } from './NoteCard.tsx'
import { Face } from './phone/PhoneApps.tsx'
import { PhoneLock } from './phone/PhoneLock.tsx'

const HUM_MS = 2400
const OPENS_MS = 650

/** A lamp stays on from when it was found; everything else is off until somebody comes in and turns it on. */
export const isTurnedOn = (
  { id, turnsOn }: PlacedThing,
  found: readonly string[],
  flipped: readonly string[],
) =>
  turnsOn !== undefined && flipped.includes(id) !== (turnsOn.lights === true && found.includes(id))

/** Whatever is on can be heard until it is off. */
export function useHum(sounds: readonly StageSoundId[]) {
  const all = sounds.join(' ')
  useEffect(() => {
    if (!all) return
    const hum = () => {
      for (const id of all.split(' ')) playSound({ id: id as StageSoundId, power: 'soft' })
    }
    hum()
    const timer = setInterval(hum, HUM_MS)
    return () => clearInterval(timer)
  }, [all])
}

/** Somebody on the phone, while the player looks around. */
export function HelperSays({
  helper: { name, portrait },
  say,
}: {
  helper: { name: string; portrait: string }
  say: string
}) {
  return (
    <motion.div
      role="status"
      initial={{ y: 24, scale: 0.8, opacity: 0 }}
      animate={{ y: 0, scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 360, damping: 20 }}
      className="flex max-w-md items-center gap-3 rounded-bubble border-3 border-ink bg-cream p-2 pr-4 text-left text-ink"
    >
      <span className="motion-safe:animate-hover">
        <Face name={name} portrait={portrait} size="size-12" />
      </span>
      <span className="text-label">
        <strong className="block font-display text-caption">{name}</strong>
        {keepThaiWords(say)}
      </span>
    </motion.div>
  )
}

/** A door up close: locked, waiting for its key or its number, or ready to go through. */
export function DoorCard({
  thing,
  door,
  bag,
  onOpen,
  onClose,
}: {
  thing: PlacedThing
  door: Door
  bag: readonly HeldItem[]
  onOpen: (() => void) | undefined
  onClose: () => void
}) {
  const { t } = useTranslation('solo')
  const [isOpening, setIsOpening] = useState(false)
  const key = bag.find(({ id }) => id === door.with)
  const isShut = door.with !== undefined && !key
  useEffect(() => {
    if (!isOpening || !onOpen) return
    const timer = setTimeout(onOpen, OPENS_MS)
    return () => clearTimeout(timer)
  }, [isOpening, onOpen])
  const open = () => {
    playSound({ id: 'door' })
    navigator.vibrate?.([20, 40, 80])
    setIsOpening(true)
  }
  const { id, name, asset, note, as } = thing
  return (
    <NoteCard
      thing={{ id, name, asset, ...(note && { note }), ...(as && { as }) }}
      onClose={onClose}
      back={t('search.goOn')}
    >
      {isShut && (
        <p role="status" className="rounded-card border-2 border-dashed border-onair px-4 py-3">
          <span aria-hidden="true">🔒</span> {keepThaiWords(door.hint || t('door.locked'))}
        </p>
      )}
      {!onOpen && <p className="text-small text-cream-dim">{t('door.later')}</p>}
      {onOpen && !isShut && door.code && !isOpening && (
        <div className="flex h-96 w-full max-w-72 flex-col rounded-card border-3 border-cream/20 bg-linear-to-b from-muted to-ink-soft p-2">
          <PhoneLock lock={{ code: door.code, hint: door.hint }} onOpen={open} />
        </div>
      )}
      {onOpen && !isShut && (!door.code || isOpening) && (
        <Button size="lg" disabled={isOpening} onClick={open}>
          {key && (
            <motion.span
              animate={isOpening ? { rotate: 90, x: 10 } : { rotate: 0 }}
              className="mr-2 inline-block"
            >
              <ItemPicture asset={key.asset} className="h-8 w-9" />
            </motion.span>
          )}
          {key ? t('door.unlock', { name: key.name }) : t('door.go')}
        </Button>
      )}
    </NoteCard>
  )
}
