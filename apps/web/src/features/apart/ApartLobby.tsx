import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import type { Player, RoomSnapshot } from '@ep/contracts'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Modal } from '../../ui/Modal.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { DoorSettings } from './DoorSettings.tsx'
import { changeDoor, kick, nextRound } from './roomActions.ts'

const COPIED_MS = 2_000

function Chair({ player, isMe, onKick }: { player: Player; isMe: boolean; onKick?: () => void }) {
  const { t } = useTranslation('lobby')
  const face = player.avatarId as AssetId | undefined
  return (
    <li
      className={`flex min-w-0 items-center gap-3 rounded-card border-2 bg-ink-soft p-2 pr-3 ${isMe ? 'border-marquee' : 'border-cream/15'} ${player.connected ? '' : 'opacity-50'}`}
    >
      <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-pill bg-cream">
        {face && hasAsset(face) ? (
          <img src={assetUrl(face, 256)} alt="" className="size-full object-cover" />
        ) : (
          <Sticker id="sticker.mic" size="sm" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display text-body font-bold">
          {player.displayName}
        </span>
        <span className="block text-caption text-cream-dim">
          {t(
            player.connected
              ? `apart.${player.role === 'jury' ? 'watches' : 'speaks'}`
              : 'apart.away',
          )}
          {isMe && ` · ${t('apart.you')}`}
        </span>
      </span>
      {onKick && (
        <Button size="sm" variant="ghost" onClick={onKick}>
          {t('apart.kick')}
        </Button>
      )}
    </li>
  )
}

function Invite({ roomCode }: { roomCode: string }) {
  const { t } = useTranslation('lobby')
  const [isCopied, setCopied] = useState(false)
  const [qrUrl, setQrUrl] = useState<string | null>(null)
  const [qrExpanded, setQrExpanded] = useState(false)
  const url = `${window.location.origin}/j/${roomCode}`

  useEffect(() => {
    let cancelled = false
    void QRCode.toDataURL(url, { margin: 1, width: 280, errorCorrectionLevel: 'M' })
      .then((dataUrl) => {
        if (!cancelled) setQrUrl(dataUrl)
      })
      .catch(() => {
        if (!cancelled) setQrUrl(null)
      })
    return () => {
      cancelled = true
    }
  }, [url])

  async function invite() {
    try {
      if (navigator.share) return await navigator.share({ title: t('apart.shareTitle'), url })
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), COPIED_MS)
    } catch {
      // Closing the share sheet is not a problem worth a message.
    }
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border-3 border-ink bg-cream p-4 text-ink shadow-offset-marquee">
        <div className="flex items-center gap-3">
          {qrUrl && (
            <button
              type="button"
              onClick={() => setQrExpanded(true)}
              aria-label={t('apart.showQr')}
              className="size-20 shrink-0 cursor-pointer overflow-hidden rounded-md border-2 border-ink bg-paper p-1 transition-transform hover:scale-105 focus-visible:outline-3 focus-visible:outline-ink"
            >
              <img
                src={qrUrl}
                alt={t('host.qrAlt', { code: roomCode })}
                className="size-full object-contain"
              />
            </button>
          )}
          <div>
            <p className="text-caption text-muted-on-cream">{t('apart.code')}</p>
            <p
              data-testid="apart-room-code"
              className="font-display text-display leading-none font-black tracking-widest"
            >
              {roomCode}
            </p>
            {qrUrl && (
              <p className="mt-1 text-micro font-bold text-muted-on-cream">
                {t('apart.tapQrHint')}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {qrUrl && (
            <Button size="sm" variant="secondary" onClick={() => setQrExpanded(true)}>
              {t('apart.showQr')}
            </Button>
          )}
          <Button size="sm" variant="primary" onClick={() => void invite()}>
            {t(isCopied ? 'apart.copied' : 'apart.invite')}
          </Button>
        </div>
      </div>
      <Modal open={qrExpanded} onClose={() => setQrExpanded(false)} title={t('apart.qrTitle')}>
        <div className="flex flex-col items-center gap-4 text-center">
          {qrUrl && (
            <div className="aspect-square w-64 max-w-full rounded-card border-3 border-ink bg-paper p-3">
              <img
                src={qrUrl}
                alt={t('host.qrAlt', { code: roomCode })}
                className="size-full object-contain"
              />
            </div>
          )}
          <p className="font-display text-hero leading-none font-black tracking-widest text-marquee">
            {roomCode}
          </p>
          <p className="text-small text-cream-dim">{t('host.scanToJoin')}</p>
          <Button size="md" variant="primary" className="w-full" onClick={() => void invite()}>
            {t(isCopied ? 'apart.copied' : 'apart.invite')}
          </Button>
        </div>
      </Modal>
    </>
  )
}

export type ApartLobbyProps = {
  snapshot: RoomSnapshot
  player: Player
  playerToken: string | null
  isHost: boolean
  stageTitle: string
  onLeave: () => void
  onOpening?: (() => void) | undefined
}

/** Where people on their own screens gather: who is here, who may still come, and the start button. */
export function ApartLobby({
  snapshot,
  player,
  playerToken,
  isHost,
  stageTitle,
  onLeave,
  onOpening,
}: ApartLobbyProps) {
  const { t } = useTranslation('lobby')
  const [isBusy, setBusy] = useState(false)
  const [hasFailed, setFailed] = useState(false)
  const { code, door, players } = snapshot
  const guests = players.filter(({ role }) => role !== 'host')
  const here = guests.filter(({ connected }) => connected)
  const speakers = here.filter(({ role }) => role === 'defendant')
  const isHostGone = players.some(({ role, connected }) => role === 'host' && !connected)
  const mayStart = isHost || (isHostGone && player.role === 'defendant')

  async function run(work: Promise<boolean>) {
    setBusy(true)
    setFailed(!(await work))
    setBusy(false)
  }

  return (
    <div className="flex flex-1 flex-col gap-4 py-2">
      <div>
        <p className="font-display text-label font-bold text-marquee">{stageTitle}</p>
        <h1 className="font-display text-heading font-black text-cream">
          {t('apart.title', { here: here.length, max: door?.maxPeople ?? here.length })}
        </h1>
      </div>
      <Invite roomCode={code} />
      <ul aria-label={t('apart.people')} className="grid gap-2">
        {guests.map((guest) => (
          <Chair
            key={guest.id}
            player={guest}
            isMe={guest.id === player.id}
            {...(isHost &&
              guest.id !== player.id && { onKick: () => void run(kick(code, guest.id)) })}
          />
        ))}
      </ul>
      {isHost && door && (
        <section
          aria-label={t('door.title')}
          className="rounded-card border-2 border-cream/15 bg-ink-soft p-4"
        >
          <DoorSettings
            door={door}
            people={here.length}
            onChange={(change) => void run(changeDoor(code, change))}
          />
          <Button
            size="sm"
            variant="secondary"
            className="mt-3 w-full"
            aria-pressed={door.isLocked}
            disabled={isBusy}
            onClick={() => void run(changeDoor(code, { isLocked: !door.isLocked }))}
          >
            {t(door.isLocked ? 'door.unlock' : 'door.lock')}
          </Button>
        </section>
      )}
      <div className="sticky bottom-0 mt-auto flex flex-col gap-2 bg-gradient-to-t from-ink via-ink to-transparent pt-4 pb-2">
        {hasFailed && (
          <p role="alert" className="text-center text-label font-bold text-marquee">
            {t('apart.failed')}
          </p>
        )}
        {mayStart ? (
          <Button
            size="lg"
            className="w-full"
            disabled={isBusy || speakers.length === 0}
            onClick={() => void run(nextRound(code, playerToken))}
          >
            {t('apart.start')}
          </Button>
        ) : (
          <p role="status" className="text-center font-display text-body font-bold text-cream">
            {t('apart.waiting')}
          </p>
        )}
        {here.length < 2 && (
          <p className="text-center text-caption text-cream-dim">{t('apart.aloneHint')}</p>
        )}
        <div className="flex justify-center gap-2">
          {onOpening && (
            <Button size="sm" variant="ghost" onClick={onOpening}>
              {t('apart.opening')}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={onLeave}>
            {t('phone.leaveSeat')}
          </Button>
        </div>
      </div>
    </div>
  )
}
