import type { PlayMode, RoundFlow, SharedEpisode, TurnOrder } from '@ep/contracts'
import { normalizeLocale, SUPPORTED_LOCALES } from '@ep/i18n'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { stages } from '../../content.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { loginPath } from '../entry/returnPath.ts'
import { FlowEditor } from './FlowEditor.tsx'
import { defaultFlow, defaultTurnOrder } from './flow.ts'
import { createRoom } from './setup.ts'
import { usePlayModes } from './usePlayModes.ts'

const modeKeys = {
  party: 'pages.roomSetup.modeParty',
  solo: 'pages.roomSetup.modeSolo',
  online: 'pages.roomSetup.modeOnline',
} as const
type SubmitState = 'idle' | 'pending' | 'auth' | 'rateLimit' | 'failed' | 'unknown'

type Choice<T extends string> = { value: T; label: string }
function Choices<T extends string>({
  label,
  choices,
  selected,
  select,
}: {
  label: string
  choices: Choice<T>[]
  selected: T | undefined
  select: (choice: T) => void
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-bold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map(({ value, label }) => (
          <Button
            key={value}
            aria-pressed={selected === value}
            variant={selected === value ? 'saved' : 'secondary'}
            onClick={() => select(value)}
          >
            {label}
          </Button>
        ))}
      </div>
    </fieldset>
  )
}

export function RoomSetup({
  initialStage,
  createdEpisode,
  initialMode = 'party',
  previewCode,
}: {
  initialStage: string
  createdEpisode?: SharedEpisode
  initialMode?: PlayMode
  previewCode?: string
}) {
  const { t, i18n } = useTranslation()
  const [, navigate] = useLocation()
  const [stageId, setStage] = useState(initialStage)
  const [locale, setLocale] = useState(
    createdEpisode?.text.locale ?? normalizeLocale(i18n.language),
  )
  const { modes, configError } = usePlayModes()
  const [selectedMode, setMode] = useState<PlayMode>(initialMode)
  const mode = modes.includes(selectedMode) ? selectedMode : modes[0]
  const [chosenFlow, setChosenFlow] = useState<RoundFlow>()
  const [turnOrder, setTurnOrder] = useState<TurnOrder>(defaultTurnOrder)
  const [status, setStatus] = useState<SubmitState>('idle')
  const busy = useRef(false)
  const active = useRef(false)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])

  async function submit() {
    if (busy.current || !mode) return
    busy.current = true
    setStatus('pending')
    try {
      const result = await createRoom({ stageId, locale, mode, flow: chosenFlow, turnOrder })
      if (!active.current) return
      if (result.status === 'created') navigate(`/room/${result.roomCode}`)
      else setStatus(result.status)
    } catch {
      if (active.current) setStatus('unknown')
    } finally {
      busy.current = false
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <fieldset disabled={status === 'pending'} className="flex flex-col gap-4">
        <Choices
          label={t('pages.roomSetup.pickStageLabel')}
          choices={[
            ...(createdEpisode
              ? [{ value: createdEpisode.shareSlug, label: createdEpisode.text.title }]
              : []),
            ...stages.map(({ spec, text }) => ({ value: spec.id, label: text.title })),
          ]}
          selected={stageId}
          select={setStage}
        />
        <Choices
          label={t('setup.locale', { ns: 'entry' })}
          choices={SUPPORTED_LOCALES.map((value) => ({ value, label: t(`lang.${value}`) }))}
          selected={locale}
          select={setLocale}
        />
        <Choices
          label={t('pages.roomSetup.playModeLabel')}
          choices={modes.map((value) => ({ value, label: t(modeKeys[value]) }))}
          selected={mode}
          select={setMode}
        />
        <Choices
          label={t('turnOrder.label', { ns: 'entry' })}
          choices={[
            { value: 'oneByOne', label: t('turnOrder.oneByOne', { ns: 'entry' }) },
            { value: 'together', label: t('turnOrder.together', { ns: 'entry' }) },
          ]}
          selected={turnOrder}
          select={setTurnOrder}
        />
        <FlowEditor flow={chosenFlow ?? defaultFlow} onChange={setChosenFlow} />
      </fieldset>
      {configError && <p role="status">{t('setup.configError', { ns: 'entry' })}</p>}
      {status === 'auth' && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border-2 border-marquee p-3"
        >
          <p className="font-display text-label font-bold">{t('setup.auth', { ns: 'entry' })}</p>
          <Link
            href={loginPath(window.location.pathname + window.location.search)}
            className={buttonClass('primary')}
          >
            {t('home.signIn', { ns: 'entry' })}
          </Link>
        </div>
      )}
      {status === 'rateLimit' && <p role="alert">{t('setup.rateLimit', { ns: 'entry' })}</p>}
      {status === 'unknown' && <p role="alert">{t('setup.timeout', { ns: 'entry' })}</p>}
      {status === 'failed' && <p role="alert">{t('pages.roomSetup.createError')}</p>}
      {import.meta.env.DEV && previewCode && (
        <Link href={`/room/${previewCode}?fake=1&stage=${stageId}`} className="min-h-11 underline">
          {t('pages.roomSetup.launchPreviewCta')}
        </Link>
      )}
      <Button disabled={status === 'pending' || !mode} onClick={() => void submit()}>
        {t(
          status === 'pending'
            ? 'pages.roomSetup.creatingLiveCta'
            : 'pages.roomSetup.launchLiveCta',
        )}
      </Button>
    </div>
  )
}
