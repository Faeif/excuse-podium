import {
  OWN_SCREEN_SPEAKERS,
  type PlayMode,
  ROOM_FORMATS,
  type RoomDoor,
  type RoomFormat,
  type RoomPacing,
  type RoomScoring,
  type RoundFlow,
  type SharedEpisode,
  STANDARD_PACING,
  STANDARD_SCORING,
  type TurnOrder,
} from '@ep/contracts'
import { normalizeLocale, SUPPORTED_LOCALES } from '@ep/i18n'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearch } from 'wouter'
import { stagesIn, stageViewFor } from '../../content.ts'
import { useSession } from '../../lib/auth-client.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { DoorSettings } from '../apart/DoorSettings.tsx'
import { loginPath } from '../entry/returnPath.ts'
import { FlowEditor } from './FlowEditor.tsx'
import { defaultFlow, defaultTurnOrder } from './flow.ts'
import { PacingEditor } from './PacingEditor.tsx'
import { ScoringEditor } from './ScoringEditor.tsx'
import { StagePoster, StageThumbnails } from './StagePicker.tsx'
import { createRoom } from './setup.ts'
import { usePlayModes } from './usePlayModes.ts'

/** Playing alone needs no room, so it is not offered here. */
type RoomPlayMode = Exclude<PlayMode, 'solo'>
const ROOM_MODES: readonly RoomPlayMode[] = ['online', 'party']
const NOTICE = 'rounded-md border-2 border-marquee bg-ink p-3 font-display text-label font-bold'
type SubmitState = 'idle' | 'pending' | 'auth' | 'quota' | 'rateLimit' | 'failed' | 'unknown'

type Choice<T extends string> = { value: T; label: string }
function SettingRow<T extends string>({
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
    <fieldset className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b-2 border-cream/10 px-4 py-3">
      <legend className="sr-only">{label}</legend>
      <span aria-hidden="true" className="font-display text-body font-bold">
        {label}
      </span>
      <div className="flex flex-wrap gap-1 rounded-md bg-ink p-1">
        {choices.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={selected === value}
            onClick={() => select(value)}
            className={`min-h-11 cursor-pointer rounded-sm px-4 font-display text-label font-bold focus-visible:outline-3 focus-visible:outline-cream ${selected === value ? 'bg-marquee text-ink' : 'text-cream-dim hover:text-cream'}`}
          >
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

const DUO_PACING: RoomPacing = {
  sabotage: 15,
  prep: 20,
  record: 15,
  sabotagePerJuror: 1,
  sabotagePerDefendant: 2,
}

type RoomPresetId = 'duo' | 'group' | 'party'

function RoomPresets({
  modes,
  active,
  onApply,
}: {
  modes: readonly RoomPlayMode[]
  active: RoomPresetId | null
  onApply: (preset: RoomPresetId) => void
}) {
  const { t } = useTranslation()
  const allPresets: readonly {
    id: RoomPresetId
    label: string
    hint: string
    mode: RoomPlayMode
  }[] = [
    {
      id: 'duo',
      label: t('pages.roomSetup.presetDuo'),
      hint: t('pages.roomSetup.presetDuoHint'),
      mode: 'online',
    },
    {
      id: 'group',
      label: t('pages.roomSetup.presetGroup'),
      hint: t('pages.roomSetup.presetGroupHint'),
      mode: 'online',
    },
    {
      id: 'party',
      label: t('pages.roomSetup.presetBig'),
      hint: t('pages.roomSetup.presetBigHint'),
      mode: 'party',
    },
  ]
  const items = allPresets.filter((item) => modes.includes(item.mode))

  if (items.length <= 1) return null
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-display text-caption font-bold text-cream-dim">
        {t('pages.roomSetup.presetsLabel')}
      </legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {items.map((item) => {
          const isChosen = active === item.id
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={isChosen}
              onClick={() => onApply(item.id)}
              className={`min-h-14 cursor-pointer rounded-card border-2 px-3 py-2.5 text-left focus-visible:outline-3 focus-visible:outline-cream ${
                isChosen
                  ? 'border-ink bg-marquee text-ink shadow-offset-onair'
                  : 'border-cream/20 bg-ink-soft text-cream hover:border-marquee'
              }`}
            >
              <span className="block font-display text-label font-black">{item.label}</span>
              <span className={`block text-micro ${isChosen ? 'text-ink/80' : 'text-cream-dim'}`}>
                {item.hint}
              </span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

function FormatPicker({
  selected,
  onSelect,
}: {
  selected: RoomFormat
  onSelect: (format: RoomFormat) => void
}) {
  const { t } = useTranslation('entry')
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-display text-caption font-bold text-cream-dim">
        {t('scoring.format.label')}
      </legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {ROOM_FORMATS.map((value) => {
          const active = selected === value
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(value)}
              className={`min-h-14 cursor-pointer rounded-card border-2 px-3 py-2.5 text-left focus-visible:outline-3 focus-visible:outline-cream ${
                active
                  ? 'border-ink bg-cream text-ink shadow-offset-logic'
                  : 'border-cream/20 bg-ink-soft text-cream hover:border-logic'
              }`}
            >
              <span className="block font-display text-label font-black">
                {t(`scoring.format.${value}`)}
              </span>
              <span
                className={`block text-micro ${active ? 'text-muted-on-cream' : 'text-cream-dim'}`}
              >
                {t(`scoring.format.${value}Hint`)}
              </span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

const STAGE_SIGNATURE_FORMAT: Partial<Record<string, RoomFormat>> = {
  'interrogation-sync': 'alibi-sync',
  'live-talkshow': 'courtroom-duel',
  'parents-curfew-2am': 'alibi-sync',
}

export function RoomSetup({
  initialStage,
  createdEpisode,
  previewCode,
  stageFixed = false,
}: {
  initialStage: string
  createdEpisode?: SharedEpisode
  previewCode?: string
  stageFixed?: boolean
}) {
  const { t, i18n } = useTranslation()
  const [, navigate] = useLocation()
  const search = useSearch()
  const searchParams = new URLSearchParams(search)
  const presetParam = searchParams.get('preset')
  const formatParam = searchParams.get('format')
  const initialPreset: RoomPresetId | null =
    presetParam === 'duo' || presetParam === 'group' || presetParam === 'party' ? presetParam : null
  const initialFormat: RoomFormat =
    formatParam === 'alibi-sync' || formatParam === 'courtroom-duel'
      ? formatParam
      : initialPreset === 'duo'
        ? 'alibi-sync'
        : (STAGE_SIGNATURE_FORMAT[initialStage] ?? 'classic')
  const [stageId, setStage] = useState(initialStage)
  const [locale, setLocale] = useState(
    createdEpisode?.text.locale ?? normalizeLocale(i18n.language),
  )
  const { modes: allModes, configError } = usePlayModes()
  const modes = ROOM_MODES.filter((mode) => allModes.includes(mode))
  const [selectedMode, setMode] = useState<RoomPlayMode>(
    initialPreset === 'party' ? 'party' : 'online',
  )
  const [format, setFormat] = useState<RoomFormat>(initialFormat)
  const mode = modes.includes(selectedMode) ? selectedMode : modes[0]
  const [chosenFlow, setChosenFlow] = useState<RoundFlow>()
  const [chosenOrder, setTurnOrder] = useState<TurnOrder>()
  const isApart = mode === 'online'
  const turnOrder = chosenOrder ?? (isApart ? 'together' : defaultTurnOrder)
  const [door, setDoor] = useState<RoomDoor>({
    maxPeople: initialPreset === 'duo' ? 2 : OWN_SCREEN_SPEAKERS,
    isListed: false,
    isLocked: false,
  })
  const [scoring, setScoring] = useState<RoomScoring>()
  const [pacing, setPacing] = useState<RoomPacing | undefined>(
    initialPreset === 'duo' ? DUO_PACING : undefined,
  )
  const activePreset: RoomPresetId | null =
    mode === 'party'
      ? 'party'
      : mode === 'online' && door.maxPeople === 2
        ? 'duo'
        : mode === 'online'
          ? 'group'
          : null

  const applyPreset = (preset: RoomPresetId) => {
    if (preset === 'duo') {
      setMode('online')
      setDoor((before) => ({ ...before, maxPeople: 2 }))
      setTurnOrder('together')
      setPacing(DUO_PACING)
      setFormat('alibi-sync')
    } else if (preset === 'group') {
      setMode('online')
      setDoor((before) => ({ ...before, maxPeople: OWN_SCREEN_SPEAKERS }))
      setTurnOrder('together')
      setPacing(undefined)
      setFormat('classic')
    } else {
      setMode('party')
      setTurnOrder('oneByOne')
      setPacing(undefined)
      setFormat('classic')
    }
  }
  const { data: session, isPending: sessionPending } = useSession()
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
      const result = await createRoom({
        stageId,
        locale,
        mode,
        flow: chosenFlow,
        turnOrder,
        ...(format !== 'classic' && { format }),
        scoring,
        pacing,
        ...(isApart && { maxPeople: door.maxPeople, isListed: door.isListed }),
      })
      if (!active.current) return
      if (result.status === 'created') navigate(`/${isApart ? 'j' : 'room'}/${result.roomCode}`)
      else setStatus(result.status)
    } catch {
      if (active.current) setStatus('unknown')
    } finally {
      busy.current = false
    }
  }

  const createdStage =
    createdEpisode && stageViewFor({ stageId: initialStage, customEpisode: createdEpisode, locale })
  const stages = stagesIn(i18n.language)
  const options = createdStage ? [createdStage, ...stages] : stages
  const stage = options.find(({ spec }) => spec.id === stageId)

  return (
    <div className="@container">
      <fieldset
        disabled={status === 'pending'}
        className="grid gap-5 pb-6 @min-[52rem]:grid-cols-[1.6fr_1fr] @min-[52rem]:grid-rows-[auto_1fr] @min-[52rem]:gap-x-8"
      >
        <div className="flex min-w-0 flex-col gap-5 @min-[52rem]:col-start-2">
          {stage && <StagePoster stage={stage} />}
          {!stageFixed && (
            <StageThumbnails
              options={options}
              selected={stageId}
              onSelect={(nextStage) => {
                setStage(nextStage)
                const suggested = STAGE_SIGNATURE_FORMAT[nextStage]
                if (suggested) setFormat(suggested)
              }}
            />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-5 @min-[52rem]:col-start-1 @min-[52rem]:row-span-2 @min-[52rem]:row-start-1">
          <RoomPresets modes={modes} active={activePreset} onApply={applyPreset} />
          <FormatPicker selected={format} onSelect={setFormat} />
          <div className="overflow-hidden rounded-card border-2 border-cream/20 bg-ink-soft">
            {isApart && (
              <div className="border-b-2 border-cream/10 px-4 py-3">
                <DoorSettings
                  door={door}
                  onChange={(change) => setDoor((before) => ({ ...before, ...change }))}
                />
              </div>
            )}
            <SettingRow
              label={t('turnOrder.label', { ns: 'entry' })}
              choices={[
                { value: 'oneByOne', label: t('turnOrder.oneByOne', { ns: 'entry' }) },
                { value: 'together', label: t('turnOrder.together', { ns: 'entry' }) },
              ]}
              selected={turnOrder}
              select={setTurnOrder}
            />
            <SettingRow
              label={t('setup.locale', { ns: 'entry' })}
              choices={SUPPORTED_LOCALES.map((value) => ({ value, label: t(`lang.${value}`) }))}
              selected={locale}
              select={setLocale}
            />
            <ScoringEditor scoring={scoring ?? STANDARD_SCORING} onChange={setScoring} />
            <PacingEditor pacing={pacing ?? STANDARD_PACING} onChange={setPacing} />
            <FlowEditor flow={chosenFlow ?? defaultFlow} onChange={setChosenFlow} />
          </div>
          {import.meta.env.DEV && previewCode && (
            <Link
              href={`/room/${previewCode}?fake=1&stage=${stageId}`}
              className="min-h-11 underline"
            >
              {t('pages.roomSetup.launchPreviewCta')}
            </Link>
          )}
        </div>
        <div className="sticky bottom-0 z-30 flex min-w-0 flex-col gap-3 pb-2 @min-[52rem]:static @min-[52rem]:col-start-2">
          {configError && (
            <p role="status" className={NOTICE}>
              {t('setup.configError', { ns: 'entry' })}
            </p>
          )}
          {!sessionPending && !session?.user && status !== 'auth' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border-2 border-cream/20 bg-ink-soft px-3 py-2 text-caption text-cream-dim">
              <span>{t('setup.guestHint', { ns: 'entry' })}</span>
              <Link
                href={loginPath(window.location.pathname + window.location.search)}
                className="font-display font-bold text-marquee hover:underline"
              >
                {t('home.signIn', { ns: 'entry' })}
              </Link>
            </div>
          )}
          {status === 'auth' && (
            <div
              role="alert"
              className={`${NOTICE} flex flex-wrap items-center justify-between gap-3`}
            >
              <p className="font-display text-label font-bold">
                {t('setup.auth', { ns: 'entry' })}
              </p>
              <Link
                href={loginPath(window.location.pathname + window.location.search)}
                className={buttonClass('primary')}
              >
                {t('home.signIn', { ns: 'entry' })}
              </Link>
            </div>
          )}
          {status === 'quota' && (
            <div
              role="alert"
              className={`${NOTICE} flex flex-wrap items-center justify-between gap-3`}
            >
              <p className="font-display text-label font-bold">
                {t('setup.quota', { ns: 'entry' })}
              </p>
              <Link href="/settings?tab=plan" className={buttonClass('primary')}>
                {t('setup.quotaCta', { ns: 'entry' })}
              </Link>
            </div>
          )}
          {status === 'rateLimit' && (
            <p role="alert" className={NOTICE}>
              {t('setup.rateLimit', { ns: 'entry' })}
            </p>
          )}
          {status === 'unknown' && (
            <p role="alert" className={NOTICE}>
              {t('setup.timeout', { ns: 'entry' })}
            </p>
          )}
          {status === 'failed' && (
            <p role="alert" className={NOTICE}>
              {t('pages.roomSetup.createError')}
            </p>
          )}
          <Button
            size="lg"
            className="w-full"
            disabled={status === 'pending' || !mode}
            onClick={() => void submit()}
          >
            {t(
              status === 'pending'
                ? 'pages.roomSetup.creatingLiveCta'
                : 'pages.roomSetup.launchLiveCta',
            )}
          </Button>
        </div>
      </fieldset>
    </div>
  )
}
