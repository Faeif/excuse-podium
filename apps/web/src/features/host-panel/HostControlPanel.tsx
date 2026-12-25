import type { RoomSnapshot } from '@ep/contracts'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { changeDoor } from '../apart/roomActions.ts'

export interface ReadinessStripData {
  ok: boolean
  postgresOk: boolean
  redisOk: boolean
}

export interface HostControlPanelProps {
  roomCode: string
  snapshot: RoomSnapshot | null
  fakeMode: boolean
  soundOn: boolean
  showSoundButton: boolean
  onToggleSound: () => void
  audioMuted: boolean
  onUnlockAudio: () => void
  onToggleMute: () => void
  commentsHidden: boolean
  onToggleComments: () => void
  onReplaySegment: () => void
  onLoadSampleClip: () => void
  onPhaseAction: (
    action:
      | { kind: 'advance'; targetPhase?: RoomSnapshot['phase'] }
      | { kind: 'pause' }
      | { kind: 'extend'; extraSeconds: number }
      | { kind: 'close'; reason?: 'host_closed' | 'finished' },
  ) => Promise<boolean>
  onKickPlayer: (playerId: string) => Promise<boolean>
}

const CONTROL_CLASS =
  'flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-l-pill border-2 border-r-0 px-2 font-display text-caption font-bold transition-opacity'
const QUIET_CONTROL = `${CONTROL_CLASS} border-ink-soft bg-ink/80 text-cream opacity-70 hover:border-marquee hover:opacity-100 focus-visible:opacity-100`
const LOUD_CONTROL = `${CONTROL_CLASS} border-marquee bg-marquee text-ink`

export function HostControlPanel({
  roomCode,
  snapshot,
  fakeMode,
  soundOn,
  showSoundButton,
  onToggleSound,
  audioMuted,
  onUnlockAudio,
  onToggleMute,
  commentsHidden,
  onToggleComments,
  onReplaySegment,
  onLoadSampleClip,
  onPhaseAction,
  onKickPlayer,
}: HostControlPanelProps) {
  const { t } = useTranslation('host')
  const { t: tCommon } = useTranslation('common')
  const { t: tLobby } = useTranslation('lobby')
  const [open, setOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [health, setHealth] = useState<ReadinessStripData | null>(null)

  const flash = useCallback((message: string) => {
    setToast(message)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 1600)
    return () => clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!open || fakeMode) return
    let active = true
    void fetch('/readyz', { credentials: 'include' })
      .then((res) => res.json())
      .then((data: { ok?: boolean; postgres?: { ok?: boolean }; redis?: { ok?: boolean } }) => {
        if (!active) return
        setHealth({
          ok: Boolean(data.ok),
          postgresOk: Boolean(data.postgres?.ok),
          redisOk: Boolean(data.redis?.ok),
        })
      })
      .catch(() => {
        if (active) setHealth({ ok: false, postgresOk: false, redisOk: false })
      })
    return () => {
      active = false
    }
  }, [fakeMode, open])

  const toggleComments = useCallback(() => {
    onToggleComments()
    flash(commentsHidden ? t('comments.shown') : t('comments.hidden'))
  }, [commentsHidden, flash, onToggleComments, t])

  const triggerAdvance = useCallback(async () => {
    const ok = await onPhaseAction({ kind: 'advance' })
    flash(ok ? t('panel.toastAdvanced') : t('panel.toastError'))
  }, [flash, onPhaseAction, t])

  const triggerPause = useCallback(async () => {
    const ok = await onPhaseAction({ kind: 'pause' })
    flash(ok ? t('panel.toastPaused') : t('panel.toastError'))
  }, [flash, onPhaseAction, t])

  const triggerExtend = useCallback(async () => {
    const ok = await onPhaseAction({ kind: 'extend', extraSeconds: 15 })
    flash(ok ? t('panel.toastExtended') : t('panel.toastError'))
  }, [flash, onPhaseAction, t])

  const triggerClose = useCallback(async () => {
    const ok = await onPhaseAction({ kind: 'close', reason: 'host_closed' })
    flash(ok ? t('panel.toastClosed') : t('panel.toastError'))
  }, [flash, onPhaseAction, t])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      const key = event.key.toLowerCase()
      if (key === 'h') {
        setOpen((prev) => !prev)
        return
      }
      if (key === 'u') {
        onUnlockAudio()
        flash(t('panel.toastUnlocked'))
      } else if (key === 'm') {
        onToggleMute()
        flash(audioMuted ? t('panel.toastUnmuted') : t('panel.toastMuted'))
      } else if (key === 'c') {
        toggleComments()
      } else if (key === 'l' || key === ' ' || key === 'k') {
        if (key === ' ') event.preventDefault()
        void triggerAdvance()
      } else if (key === 'p') {
        void triggerPause()
      } else if (key === 'r') {
        onReplaySegment()
        flash(t('panel.toastReplay'))
      } else if (key === 's') {
        onLoadSampleClip()
        flash(t('panel.toastSample'))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    audioMuted,
    flash,
    onLoadSampleClip,
    onReplaySegment,
    onToggleMute,
    onUnlockAudio,
    t,
    toggleComments,
    triggerAdvance,
    triggerPause,
  ])

  const nonHostPlayers = (snapshot?.players ?? []).filter((p) => p.role !== 'host' && p.connected)

  return (
    <>
      <div
        data-host-controls
        className="fixed top-1/2 right-0 z-40 flex -translate-y-1/2 flex-col items-end gap-2"
      >
        {showSoundButton && (
          <button
            type="button"
            aria-label={soundOn ? tCommon('preview.mute') : tCommon('preview.unmute')}
            onClick={onToggleSound}
            className={soundOn ? QUIET_CONTROL : LOUD_CONTROL}
          >
            <Sticker id="sticker.megaphone" size="sm" />
            {!soundOn && snapshot?.phase === 'LOBBY' && <span>{tCommon('preview.unmute')}</span>}
          </button>
        )}
        <button
          type="button"
          aria-label={`${t('panel.toggleButton')} (H)`}
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className={QUIET_CONTROL}
        >
          <Sticker id="sticker.sliders" size="sm" />
        </button>
      </div>

      {open && (
        <aside
          aria-label={t('panel.title')}
          className="fixed inset-y-4 left-4 z-50 flex w-full max-w-sm flex-col overflow-y-auto"
        >
          <Card variant="stage" className="flex flex-1 flex-col gap-4 border-marquee bg-ink p-4">
            <div className="flex items-center justify-between gap-2 border-b-2 border-ink-soft pb-3">
              <h2 className="font-display text-label font-black text-marquee">
                {t('panel.title')}
              </h2>
              <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
                {t('panel.close')}
              </Button>
            </div>

            {toast && (
              <div
                role="status"
                className="rounded-md border-2 border-saved bg-ink-soft px-3 py-2 font-display text-caption font-bold text-saved"
              >
                {toast}
              </div>
            )}

            <section className="flex flex-col gap-2">
              <p className="font-display text-caption font-bold text-cream-dim">
                {t('panel.healthHeading')}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <Pill tone={health?.ok ? 'saved' : 'marquee'}>
                  {t('panel.healthApi')}:{' '}
                  {health?.ok ? t('panel.healthReady') : t('panel.healthDegraded')}
                </Pill>
                <Pill tone={health?.postgresOk ? 'saved' : 'ink'}>
                  {t('panel.healthDb')}:{' '}
                  {health?.postgresOk ? t('panel.healthReady') : t('panel.healthDegraded')}
                </Pill>
                <Pill tone={health?.redisOk ? 'saved' : 'ink'}>
                  {t('panel.healthRealtime')}:{' '}
                  {health?.redisOk ? t('panel.healthReady') : t('panel.healthDegraded')}
                </Pill>
              </div>
            </section>

            <section className="flex flex-col gap-2">
              <p className="font-display text-caption font-bold text-cream-dim">
                {t('panel.hotkeysHeading')}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    onUnlockAudio()
                    flash(t('panel.toastUnlocked'))
                  }}
                >
                  {t('panel.actionUnlock')}
                </Button>
                <Button size="sm" variant="primary" onClick={() => void triggerAdvance()}>
                  {t('panel.actionLockStart')}
                </Button>
                <Button size="sm" variant="primary" onClick={() => void triggerAdvance()}>
                  {t('panel.actionAdvance')}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => void triggerPause()}>
                  {t('panel.actionPause')}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => void triggerExtend()}>
                  {t('panel.actionExtend')}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    onToggleMute()
                    flash(audioMuted ? t('panel.toastUnmuted') : t('panel.toastMuted'))
                  }}
                >
                  {t('panel.actionMute')}
                </Button>
                <Button size="sm" variant="secondary" onClick={toggleComments}>
                  {commentsHidden ? t('comments.show') : t('comments.hide')}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    onReplaySegment()
                    flash(t('panel.toastReplay'))
                  }}
                >
                  {t('panel.actionReplay')}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    onLoadSampleClip()
                    flash(t('panel.toastSample'))
                  }}
                >
                  {t('panel.actionSample')}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => void triggerAdvance()}>
                  {t('panel.actionSkip')}
                </Button>
              </div>
              <Button size="sm" variant="danger" onClick={() => void triggerClose()}>
                {t('panel.actionClose')}
              </Button>
            </section>

            {nonHostPlayers.length > 0 && (
              <section className="flex flex-col gap-2 border-t-2 border-ink-soft pt-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-caption font-bold text-cream-dim">
                    {t('panel.playersHeading')}
                  </p>
                  <Button
                    size="sm"
                    variant={snapshot?.door?.isLocked ? 'primary' : 'secondary'}
                    aria-pressed={snapshot?.door?.isLocked ?? false}
                    onClick={async () => {
                      const isLocked = !snapshot?.door?.isLocked
                      if (!(await changeDoor(roomCode, { isLocked }))) flash(t('panel.toastError'))
                    }}
                  >
                    {tLobby(snapshot?.door?.isLocked ? 'door.unlock' : 'door.lock')}
                  </Button>
                </div>
                <ul className="flex flex-col gap-1.5">
                  {nonHostPlayers.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-ink-soft bg-ink-soft/60 px-3 py-1.5"
                    >
                      <span className="truncate font-display text-small font-bold text-cream">
                        {p.displayName}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          const ok = await onKickPlayer(p.id)
                          flash(ok ? t('panel.kickedToast') : t('panel.toastError'))
                        }}
                      >
                        {t('panel.kickPlayer')}
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </Card>
        </aside>
      )}
    </>
  )
}
