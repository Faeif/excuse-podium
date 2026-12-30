import type { HeldItem, SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { play, playSound } from '../../sfx/sfx.ts'
import { SandboxHost } from '../../stage/SandboxHost.tsx'
import { ItemPicture } from '../../stage/ThingPicture.tsx'
import { Button } from '../../ui/Button.tsx'
import { Modal } from '../../ui/Modal.tsx'
import { DeviceViewer } from './ChallengeControls.tsx'
import { NoteCard } from './NoteCard.tsx'
import { FoundPhone } from './phone/FoundPhone.tsx'
import { PhoneOverlay } from './phone/PhoneFrame.tsx'
import { bagOf } from './useSoloGame.ts'

/** Always room for one more, so an empty bag still looks like one. */
const SLOTS_IN_ROW = 4
const slotsFor = (count: number) =>
  Math.max(2, Math.ceil((count + 1) / SLOTS_IN_ROW)) * SLOTS_IN_ROW

/** What the player carries: look at it again, use it here, or show it to whoever is in front of them. */
export function Bag({
  turn,
  onUse,
  onActivate,
  onShow,
  onClose,
}: {
  turn: SoloTurnResponse
  /** Looks around with this tool in hand. Missing where there is nothing to look at. */
  onUse?: ((tool: string) => void) | undefined
  /** Triggers an active item action (`item.action`) on the server. */
  onActivate?: ((item: string) => void) | undefined
  onShow?: { to: string; show: (item: string) => void } | undefined
  onClose: () => void
}) {
  const { t } = useTranslation('solo')
  useEffect(() => playSound({ id: 'zip', power: 'soft' }), [])
  const [open, setOpen] = useState<HeldItem | null>(null)
  const items = bagOf(turn)
  const device = open ? turn.devices?.[open.id] : undefined
  const phone = open && (turn.phones?.[open.id] ?? (device?.kind === 'phone' ? device.data : null))
  const customDeviceWidget =
    device?.kind === 'custom'
      ? turn.widgets?.find((widget) => widget.id === device.widgetId)
      : undefined
  const leaveWith = (action: () => void) => {
    play('whoosh')
    onClose()
    action()
  }
  const spare = slotsFor(items.length) - items.length
  return (
    <Modal open title={t('bag.title')} onClose={onClose}>
      <p className="mb-3 text-small text-cream-dim">
        {t(items.length > 0 ? 'bag.hint' : 'bag.empty')}
      </p>
      <ul className="grid grid-cols-4 gap-2.5">
        {items.map((item, index) => (
          <motion.li
            key={item.id}
            initial={{ y: -30, rotate: index % 2 ? 14 : -14, opacity: 0 }}
            animate={{ y: 0, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 15, delay: index * 0.05 }}
          >
            <button
              type="button"
              onClick={() => {
                play('tap')
                setOpen(item)
              }}
              className="flex w-full cursor-pointer flex-col items-center gap-1 rounded-md text-center font-display text-caption font-bold focus-visible:outline-3 focus-visible:outline-cream"
            >
              <span
                className={`relative flex aspect-square w-full items-center justify-center rounded-md border-3 bg-linear-to-b from-cream to-cream-warm hover:border-marquee ${item.tool ? 'border-marquee' : 'border-cream-dim'}`}
              >
                <ItemPicture
                  asset={item.asset}
                  className="absolute inset-1.5 size-[calc(100%-0.75rem)]"
                />
                {item.tool && (
                  <span className="absolute -top-2 -right-1.5 rounded-pill bg-marquee px-1.5 text-micro font-black text-ink">
                    {t('bag.tool')}
                  </span>
                )}
              </span>
              <span className="line-clamp-2">{keepThaiWords(item.name)}</span>
            </button>
          </motion.li>
        ))}
        {Array.from({ length: spare }, (_, i) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: empty slots are all the same
            key={i}
            aria-hidden="true"
            className="aspect-square rounded-md border-2 border-dashed border-cream/15"
          />
        ))}
      </ul>
      {open && phone && (
        <PhoneOverlay label={open.name} onClose={() => setOpen(null)}>
          <FoundPhone phone={phone} isOpen onOpened={() => {}} />
        </PhoneOverlay>
      )}
      {open && !phone && device && device.kind === 'custom' && customDeviceWidget && (
        <Modal open title={device.title} onClose={() => setOpen(null)}>
          <div className="mx-auto aspect-[4/3] w-full max-w-md overflow-hidden rounded-md border-2 border-cream/20 bg-ink">
            <SandboxHost
              mode="device"
              title={device.title}
              code={customDeviceWidget.code}
              width={440}
              height={330}
              knobs={Object.fromEntries(customDeviceWidget.knobs.map((k) => [k.id, k.value]))}
              className="size-full"
            />
          </div>
          {open.action && onActivate && (
            <div className="mt-3 flex justify-end">
              <Button onClick={() => leaveWith(() => onActivate(open.id))}>
                {t('bag.activate')}
              </Button>
            </div>
          )}
        </Modal>
      )}
      {open && !phone && device && device.kind !== 'phone' && device.kind !== 'custom' && (
        <DeviceViewer
          device={device}
          meterValue={turn.meters[0]?.value}
          onActivate={
            open.action && onActivate ? () => leaveWith(() => onActivate(open.id)) : undefined
          }
          onClose={() => setOpen(null)}
        />
      )}
      {open && !phone && (!device || (device.kind === 'custom' && !customDeviceWidget)) && (
        <NoteCard thing={open} onClose={() => setOpen(null)}>
          {(open.tool && onUse) || (open.action && onActivate) || onShow ? (
            <div className="flex flex-wrap justify-center gap-2">
              {open.action && onActivate && (
                <Button onClick={() => leaveWith(() => onActivate(open.id))}>
                  {t('bag.activate')}
                </Button>
              )}
              {open.tool && onUse && (
                <Button
                  variant={open.action && onActivate ? 'secondary' : 'primary'}
                  onClick={() => leaveWith(() => onUse(open.id))}
                >
                  {t('bag.use')}
                </Button>
              )}
              {onShow && (
                <Button
                  variant={
                    (open.tool && onUse) || (open.action && onActivate) ? 'secondary' : 'primary'
                  }
                  onClick={() => leaveWith(() => onShow.show(open.id))}
                >
                  {t('bag.show', { name: onShow.to })}
                </Button>
              )}
            </div>
          ) : null}
        </NoteCard>
      )}
    </Modal>
  )
}
