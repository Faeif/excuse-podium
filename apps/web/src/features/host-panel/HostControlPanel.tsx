import type { RoomSnapshot } from '@ep/contracts'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Pill } from '../../ui/Pill.tsx'

export interface ReadinessStripData {
  ok: boolean
  postgresOk: boolean
  redisOk: boolean
}

export interface HostControlPanelProps {
  roomCode: string
  snapshot: RoomSnapshot | null
  fakeMode: boolean
  audioMuted: boolean
  textModeForced: boolean
  onUnlockAudio: () => void
  onToggleMute: () => void
  onToggleTextMode: () => void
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

export function HostControlPanel({
  snapshot,
  fakeMode,
  audioMuted,
  textModeForced,
  onUnlockAudio,
  onToggleMute,
  onToggleTextMode,
  onReplaySegment,
  onLoadSampleClip,
  onPhaseAction,
  onKickPlayer,
}: HostControlPanelProps) {
  const { t } = useTranslation('host')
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
      } else if (key === 'l' || key === ' ' || key === 'k') {
        if (key === ' ') event.preventDefault()
        void triggerAdvance()
      } else if (key === 'p') {
        void triggerPause()
      } else if (key === 't') {
        onToggleTextMode()
        flash(textModeForced ? t('panel.toastTextOff') : t('panel.toastTextOn'))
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
    onToggleTextMode,
    onUnlockAudio,
    t,
    textModeForced,
    triggerAdvance,
    triggerPause,
  ])

  const nonHostPlayers = (snapshot?.players ?? []).filter((p) => p.role !== 'host' && p.connected)

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="fixed bottom-4 left-4 z-40 min-h-11 cursor-pointer rounded-pill border-2 border-ink-soft bg-ink/80 px-3 py-1.5 font-display text-caption font-bold text-cream-dim opacity-45 transition-opacity hover:border-marquee hover:text-cream hover:opacity-100"
      >
        {t('panel.toggleButton')} (H)
      </button>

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
                <Button
                  size="sm"
                  variant={textModeForced ? 'primary' : 'secondary'}
                  onClick={() => {
                    onToggleTextMode()
                    flash(textModeForced ? t('panel.toastTextOff') : t('panel.toastTextOn'))
                  }}
                >
                  {t('panel.actionTextMode')}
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
                <p className="font-display text-caption font-bold text-cream-dim">
                  {t('panel.playersHeading')}
                </p>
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
