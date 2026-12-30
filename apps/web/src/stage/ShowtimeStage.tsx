import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import {
  judgePointScale,
  judgeScoreToPoints,
  SCORE_MAX_TOTAL,
  type SharedEpisode,
  type TurnResponse,
  type TurnStamp,
} from '@ep/contracts'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import i18n from '../app/i18n.ts'
import { stageSpecs, stagesIn } from '../content.ts'
import { DefendantAvatar } from '../features/showtime/BroadcastChrome.tsx'
import { play } from '../sfx/sfx.ts'
import {
  LanguageSwitcher,
  ScorePaddle,
  type ScorePaddleTilt,
  ScoreReceipt,
  type ScoreReceiptItem,
  Sticker,
  useCountUp,
  VerdictStamp,
  type VerdictStampTone,
} from '../ui/index.ts'
import { SceneCast } from './SceneCast.tsx'
import { LazyThreeStage } from './three/LazyThreeStage.tsx'

export interface ShowtimeScoreChip {
  playerId: string
  displayName: string
  totalScore: number
  mysteryHidden: boolean
  active?: boolean
}

export interface FloatingReaction {
  id: AssetId
  count: number
}

export interface ShowtimeStageProps {
  stageId?: string
  stageTitle: string
  defendantName: string
  defendantAvatarId?: string
  defendantSeat: number
  durationSeconds: number
  believabilityPole: number
  /** The room reads the excuse first, then hears the verdict. */
  phase: 'excuse' | 'verdict'
  result: TurnResponse
  createdEpisode?: SharedEpisode
  jurorNamesById?: Record<string, string>
  isCastSpeaking?: boolean
  /** When true, holds the active judge's speaking beat until live TTS finishes (capped at 9s). */
  holdWhileSpeaking?: boolean
  getVoiceRmsLevel?: () => number
  onActiveJudgeChange?: (judgeIndex: number) => void
  scoreChips: readonly ShowtimeScoreChip[]
  reactions: readonly FloatingReaction[]
  onNext?: () => void
}

const builtInName = (castId: string) =>
  stagesIn(i18n.language).find(({ text }) => text.cast[castId])?.text.cast[castId]?.name

export function resolveCastName(castId: string, overrides?: Record<string, string>): string {
  return overrides?.[castId] ?? builtInName(castId) ?? i18n.t('roles.mc')
}

export function poleToSavedPercent(believabilityPole: number): number {
  const clamped = Math.max(-100, Math.min(100, believabilityPole))
  return Math.round(((clamped + 100) / 200) * 100)
}

export interface TranscriptPart {
  start: number
  text: string
  mark: 'none' | 'must' | 'banned'
}

/** Splits what was said around the words that earned or cost points. */
export function markSpokenWords(
  transcript: string,
  mustWords: readonly string[],
  bannedWords: readonly string[],
): TranscriptPart[] {
  const haystack = transcript.toLowerCase()
  const marks = new Array<TranscriptPart['mark']>(transcript.length).fill('none')
  const paint = (words: readonly string[], mark: TranscriptPart['mark']) => {
    for (const word of words) {
      const needle = word.trim().toLowerCase()
      if (!needle) continue
      let at = haystack.indexOf(needle)
      while (at !== -1) {
        marks.fill(mark, at, at + needle.length)
        at = haystack.indexOf(needle, at + needle.length)
      }
    }
  }
  paint(mustWords, 'must')
  paint(bannedWords, 'banned')

  const parts: TranscriptPart[] = []
  for (let start = 0; start < transcript.length; ) {
    const mark = marks[start] ?? 'none'
    let end = start + 1
    while (end < transcript.length && (marks[end] ?? 'none') === mark) end += 1
    parts.push({ start, text: transcript.slice(start, end), mark })
    start = end
  }
  return parts
}

export function formatScoreChipValue(
  chip: Pick<ShowtimeScoreChip, 'totalScore' | 'mysteryHidden'>,
): string {
  return chip.mysteryHidden ? '???' : String(Math.round(chip.totalScore))
}

export function resolveStageBackground(
  stageId: string | undefined,
  createdBackdrop?: string,
): string | null {
  const backdrop = (createdBackdrop ?? stageSpecs.find(({ id }) => id === stageId)?.backdrop) as
    | AssetId
    | undefined
  return backdrop && hasAsset(backdrop) ? assetUrl(backdrop, 1536) : null
}

/** Minimum time a judge speaks before slamming up their score paddle. */
const JUDGE_SPEAK_MS = 2_200
/** Safety cap so a stalled audio stream never blocks the score paddle indefinitely. */
const JUDGE_SPEAK_MAX_MS = 9_000
/** How long the giant center-screen judge score pop-up holds before shrinking into its dock. */
const PADDLE_POPUP_MS = 1_200
/** Beat after the score paddle docks before auto-advancing to the next judge. */
const JUDGE_AFTER_DOCK_MS = 1_500
/** Pause after the final judge's paddle docks so every score settles before the grand verdict stamp slams. */
const VERDICT_DELAY_AFTER_DOCK_MS = 1_200
/** How long the grand full-screen verdict stamp holds on screen before advancing to the next defendant or results. */
const VERDICT_HOLD_MS = 4_500

const JUDGE_SPOTS = ['left', 'centre', 'right'] as const

const DOCKED_PADDLE_POSITIONS: Record<
  1 | 2 | 3,
  readonly { posClass: string; tilt: ScorePaddleTilt }[]
> = {
  1: [{ posClass: 'top-1/4 right-5', tilt: 'right' }],
  2: [
    { posClass: 'top-1/4 left-5', tilt: 'left' },
    { posClass: 'top-1/4 right-5', tilt: 'right' },
  ],
  3: [
    { posClass: 'top-1/4 left-5', tilt: 'left' },
    { posClass: 'top-24 left-1/2 -translate-x-1/2', tilt: 'center' },
    { posClass: 'top-1/4 right-5', tilt: 'right' },
  ],
}

const JUDGE_ACCENTS = [
  {
    border: 'border-logic',
    pill: 'bg-logic text-cream',
    activePill: 'border-cream bg-logic text-cream',
  },
  {
    border: 'border-chaos',
    pill: 'bg-chaos text-ink',
    activePill: 'border-cream bg-chaos text-ink',
  },
  {
    border: 'border-drama',
    pill: 'bg-drama text-cream',
    activePill: 'border-cream bg-drama text-cream',
  },
] as const

const STAMP_CONFIG: Record<
  TurnStamp,
  {
    headlineKey:
      | 'stage.showtime.stampSavedHeadline'
      | 'stage.showtime.stampCapHeadline'
      | 'stage.showtime.stampChaosHeadline'
    subKey:
      | 'stage.showtime.stampSavedSub'
      | 'stage.showtime.stampCapSub'
      | 'stage.showtime.stampChaosSub'
    tone: VerdictStampTone
  }
> = {
  saved: {
    headlineKey: 'stage.showtime.stampSavedHeadline',
    subKey: 'stage.showtime.stampSavedSub',
    tone: 'saved',
  },
  cap: {
    headlineKey: 'stage.showtime.stampCapHeadline',
    subKey: 'stage.showtime.stampCapSub',
    tone: 'onair',
  },
  chaos: {
    headlineKey: 'stage.showtime.stampChaosHeadline',
    subKey: 'stage.showtime.stampChaosSub',
    tone: 'chaos',
  },
}

export function ShowtimeStage({
  stageId,
  stageTitle,
  defendantName,
  defendantAvatarId,
  defendantSeat,
  durationSeconds,
  believabilityPole,
  phase,
  result,
  createdEpisode,
  jurorNamesById = {},
  isCastSpeaking = false,
  holdWhileSpeaking = false,
  getVoiceRmsLevel,
  onActiveJudgeChange,
  scoreChips,
  reactions,
  onNext,
}: ShowtimeStageProps) {
  const { t } = useTranslation()
  const reducedMotion = useReducedMotion()
  const replies = result.replies
  const turnKey = `${result.turnId}:${phase}`
  const [judgeStep, setJudgeStep] = useState({ key: turnKey, idx: 0, manual: false })
  const judgeIdx = judgeStep.key === turnKey ? judgeStep.idx : 0
  const manualStepped = judgeStep.key === turnKey ? judgeStep.manual : false

  const safeJudgeIdx = Math.min(judgeIdx, Math.max(0, replies.length - 1))
  const activeReply = phase === 'verdict' ? replies[safeJudgeIdx] : replies[0]
  const hasMoreJudges = phase === 'verdict' && safeJudgeIdx < replies.length - 1
  const activeAccent = JUDGE_ACCENTS[safeJudgeIdx % JUDGE_ACCENTS.length] ?? JUDGE_ACCENTS[0]

  // 3-beat choreography per judge: speak first -> giant score pop-up -> shrink & dock.
  const judgePopupKey = phase === 'verdict' && activeReply ? `${turnKey}:${safeJudgeIdx}` : ''
  const [beatState, setBeatState] = useState<{
    key: string
    stage: 'speaking' | 'popup' | 'docked'
  }>({
    key: '',
    stage: 'speaking',
  })
  const [speakFloorDoneKey, setSpeakFloorDoneKey] = useState('')
  const judgeStage: 'speaking' | 'popup' | 'docked' = !judgePopupKey
    ? 'speaking'
    : reducedMotion
      ? 'docked'
      : beatState.key === judgePopupKey
        ? beatState.stage
        : 'speaking'

  const onActiveJudgeChangeRef = useRef(onActiveJudgeChange)
  onActiveJudgeChangeRef.current = onActiveJudgeChange
  useEffect(() => {
    if (phase === 'verdict' && judgeStage === 'speaking') {
      onActiveJudgeChangeRef.current?.(safeJudgeIdx)
    }
  }, [phase, judgeStage, safeJudgeIdx])

  useEffect(() => {
    if (!judgePopupKey || reducedMotion || judgeStage !== 'speaking') return
    const floorTimer = window.setTimeout(() => setSpeakFloorDoneKey(judgePopupKey), JUDGE_SPEAK_MS)
    const maxTimer = window.setTimeout(
      () => setBeatState({ key: judgePopupKey, stage: 'popup' }),
      JUDGE_SPEAK_MAX_MS,
    )
    return () => {
      window.clearTimeout(floorTimer)
      window.clearTimeout(maxTimer)
    }
  }, [judgePopupKey, judgeStage, reducedMotion])

  useEffect(() => {
    if (!judgePopupKey || reducedMotion || judgeStage !== 'speaking') return
    if (speakFloorDoneKey !== judgePopupKey) return
    if (!holdWhileSpeaking) {
      setBeatState({ key: judgePopupKey, stage: 'popup' })
    }
  }, [judgePopupKey, judgeStage, reducedMotion, speakFloorDoneKey, holdWhileSpeaking])

  useEffect(() => {
    if (!judgePopupKey || reducedMotion) return
    if (judgeStage === 'speaking') return
    if (judgeStage === 'popup') {
      const timer = window.setTimeout(
        () => setBeatState({ key: judgePopupKey, stage: 'docked' }),
        PADDLE_POPUP_MS,
      )
      return () => window.clearTimeout(timer)
    }
    if (!manualStepped && hasMoreJudges) {
      const timer = window.setTimeout(() => {
        setJudgeStep((prev) => ({
          key: turnKey,
          idx: Math.min(replies.length - 1, (prev.key === turnKey ? prev.idx : 0) + 1),
          manual: false,
        }))
      }, JUDGE_AFTER_DOCK_MS)
      return () => window.clearTimeout(timer)
    }
    return undefined
  }, [
    judgePopupKey,
    judgeStage,
    reducedMotion,
    manualStepped,
    hasMoreJudges,
    turnKey,
    replies.length,
  ])

  const paddleExpanded = judgeStage === 'popup'
  const paddleDocked = judgeStage === 'docked'
  const allJudgesDocked = phase === 'verdict' && !hasMoreJudges && paddleDocked

  // Give the last judge's score paddle time to land and settle before slamming the grand verdict stamp.
  const finaleKey = allJudgesDocked ? `${turnKey}:finale` : ''
  const [verdictReadyKey, setVerdictReadyKey] = useState('')
  const verdictRevealed =
    Boolean(finaleKey) && (Boolean(reducedMotion) || verdictReadyKey === finaleKey)

  useEffect(() => {
    if (!finaleKey || reducedMotion) return
    const timer = window.setTimeout(
      () => setVerdictReadyKey(finaleKey),
      VERDICT_DELAY_AFTER_DOCK_MS,
    )
    return () => window.clearTimeout(timer)
  }, [finaleKey, reducedMotion])

  // Grand verdict finale: slam full-screen stamp with SFX & recoil shake, hold on screen, then auto-advance.
  const stampRevealKey = verdictRevealed ? `${turnKey}:stamp` : ''
  const onNextRef = useRef(onNext)
  onNextRef.current = onNext
  const advancedTurnRef = useRef('')

  useEffect(() => {
    if (!stampRevealKey) return
    if (!reducedMotion) {
      play('boom')
      play(result.stamp === 'saved' ? 'sparkle' : result.stamp === 'cap' ? 'sting' : 'boing')
    }
    if (!onNextRef.current || advancedTurnRef.current === stampRevealKey) return
    const timer = window.setTimeout(() => {
      if (advancedTurnRef.current === stampRevealKey) return
      advancedTurnRef.current = stampRevealKey
      onNextRef.current?.()
    }, VERDICT_HOLD_MS)
    return () => window.clearTimeout(timer)
  }, [stampRevealKey, reducedMotion, result.stamp])

  const rolledTotalScore = useCountUp(
    result.aiScore,
    540,
    `${result.turnId}:${verdictRevealed ? 'reveal' : 'wait'}`,
    Boolean(reducedMotion) || !verdictRevealed,
  )

  const savedPct = poleToSavedPercent(believabilityPole)
  const capPct = 100 - savedPct
  const spoken = markSpokenWords(result.transcript, result.matchedMustWords, result.hitBannedWords)
  const primarySnipe = result.snipedHits[0]
  const snipeRevealed = Boolean(primarySnipe) && verdictRevealed

  const castNamesById =
    createdEpisode &&
    Object.fromEntries(Object.entries(createdEpisode.text.cast).map(([id, c]) => [id, c.name]))
  const visibleReplies = phase === 'verdict' ? replies : replies.slice(0, 1)
  const actors = visibleReplies.map(({ castId, pose }, idx) => {
    const member = createdEpisode?.cast.find(({ id }) => id === castId)
    return {
      id: castId,
      name: resolveCastName(castId, castNamesById),
      // Only the speaking judge and judges who already spoke react; waiting judges stay neutral.
      pose: phase === 'verdict' && idx <= safeJudgeIdx ? pose : ('neutral' as const),
      asset: member?.asset,
      ...(member?.visual && { visual: member.visual }),
      spot:
        visibleReplies.length === 1
          ? ('centre' as const)
          : visibleReplies.length === 2
            ? idx === 0
              ? ('left' as const)
              : ('right' as const)
            : JUDGE_SPOTS[idx],
    }
  })
  const stampMeta = STAMP_CONFIG[result.stamp]
  const stageBgUrl = resolveStageBackground(stageId, createdEpisode?.backdrop)

  const breakdown = result.scoreBreakdown
  const judgeMax = breakdown?.judgeMax ?? judgePointScale(replies.length)
  const judgePoints = replies.map(
    (reply, idx) => breakdown?.judgePoints[idx] ?? judgeScoreToPoints(reply.score, replies.length),
  )
  const roundScoreMax = breakdown?.aiMax ?? (result.aiScore > SCORE_MAX_TOTAL ? 1000 : 85)
  const receiptItems: ScoreReceiptItem[] = []
  if (phase === 'verdict') {
    const judgesSum = breakdown?.judgesTotal ?? judgePoints.reduce((acc, pts) => acc + pts, 0)
    receiptItems.push({
      id: 'judges',
      label: t('stage.showtime.receipt.judges'),
      value: `${judgesSum}`,
      tone: 'neutral',
    })
    if (breakdown && breakdown.durationBonus > 0) {
      receiptItems.push({
        id: 'duration',
        label: t('stage.showtime.receipt.duration'),
        value: `+${breakdown.durationBonus}`,
        tone: 'neutral',
      })
    }
    if (breakdown && breakdown.mustBonus > 0) {
      receiptItems.push({
        id: 'must',
        label: t('stage.showtime.receipt.must'),
        value: `+${breakdown.mustBonus}`,
        tone: 'saved',
      })
    }
    if (breakdown && breakdown.bannedPenalty < 0) {
      receiptItems.push({
        id: 'banned',
        label: t('stage.showtime.receipt.banned'),
        value: `${breakdown.bannedPenalty}`,
        tone: 'onair',
      })
    }
    if (result.challengeBonus !== null && result.challengeBonus > 0) {
      receiptItems.push({
        id: 'challenge',
        label: t('stage.showtime.receipt.challenge'),
        value: `+${result.challengeBonus}`,
        tone: 'marquee',
      })
    }
    if (result.inputMultiplier !== 1) {
      receiptItems.push({
        id: 'multiplier',
        label: t('stage.showtime.receipt.multiplier'),
        value: `×${result.inputMultiplier}`,
        tone: 'neutral',
      })
    }
  }

  const handleAdvanceJudge = () => {
    setJudgeStep({
      key: turnKey,
      idx: Math.min(replies.length - 1, judgeIdx + 1),
      manual: true,
    })
  }

  return (
    <motion.section
      aria-label={t('stage.showtime.stageAria')}
      animate={
        !reducedMotion && verdictRevealed
          ? { x: [0, -10, 10, -7, 7, -3, 3, 0], y: [0, 6, -5, 4, -3, 0] }
          : snipeRevealed && !reducedMotion
            ? { x: [0, -6, 6, -4, 4, 0], y: 0 }
            : { x: 0, y: 0 }
      }
      transition={{ duration: 0.38 }}
      className="relative flex min-h-full w-full flex-col justify-between overflow-hidden bg-ink p-5 text-cream motion-reduce:transform-none"
    >
      {createdEpisode?.stageVisual?.kind === 'stage-3d' ? (
        <div className="pointer-events-none absolute inset-0">
          <LazyThreeStage stageVisual={createdEpisode.stageVisual} />
        </div>
      ) : (
        stageBgUrl && (
          <img
            src={stageBgUrl}
            alt={stageTitle}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-70"
          />
        )
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/75 via-ink/25 to-ink/90" />

      {/* Top Bar: Episode + Live Believability Pole + Language + ON AIR */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="font-display text-title font-black italic tracking-tight text-marquee">
            {t('app.wordmark')}
          </span>
          <span className="rounded-pill border-2 border-cream bg-ink-soft px-3 py-1 font-display text-caption font-bold text-cream">
            {stageTitle}
          </span>
        </div>

        <div className="flex items-center gap-2 rounded-pill border-2 border-cream bg-ink-soft px-3 py-1">
          <span className="rounded-pill bg-onair px-2 py-0.5 font-display text-micro font-extrabold text-cream">
            {t('stage.showtime.poleCap')}
          </span>
          <div
            title={t('stage.showtime.poleTitle')}
            className="flex h-3 w-36 overflow-hidden rounded-pill border-2 border-ink bg-ink sm:w-40"
          >
            <div
              className="h-full bg-onair transition-all duration-normal motion-reduce:transition-none"
              style={{ width: `${capPct}%` }}
            />
            <div
              className="h-full bg-saved transition-all duration-normal motion-reduce:transition-none"
              style={{ width: `${savedPct}%` }}
            />
          </div>
          <span className="rounded-pill bg-saved px-2 py-0.5 font-display text-micro font-extrabold text-ink">
            {t('stage.showtime.poleSaved')}
          </span>
          <span className="font-display text-caption font-bold text-cream">
            {t('stage.showtime.poleSummary', { pct: savedPct })}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <LanguageSwitcher compact />
          <span className="rounded-pill bg-onair px-3 py-1 font-display text-caption font-extrabold text-cream">
            {t('stage.showtime.onAir')}
          </span>
        </div>
      </header>

      {/* Defendant-on-Trial Spotlight + Final Verdict Stamp + Sequential Judge Stepper */}
      <div className="relative z-20 mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-3 rounded-card border-2 border-marquee bg-ink/90 px-3.5 py-2 shadow-stage">
            <DefendantAvatar
              name={defendantName}
              avatarId={defendantAvatarId}
              seat={defendantSeat}
              size="sm"
            />
            <div className="min-w-0">
              <p className="font-display text-caption font-bold text-marquee">
                {t(
                  phase === 'verdict'
                    ? 'stage.showtime.judgingTarget'
                    : 'stage.showtime.listeningTarget',
                  { seat: defendantSeat },
                )}
              </p>
              <p className="truncate font-display text-title leading-tight font-black text-cream">
                {defendantName}
              </p>
            </div>
          </div>
        </div>

        {phase === 'verdict' && replies.length > 0 && (
          <div
            role="tablist"
            aria-label={t('stage.showtime.stageAria')}
            className="flex flex-wrap items-center gap-2"
          >
            {replies.map((reply, idx) => {
              const name = resolveCastName(reply.castId, castNamesById)
              const isCurrent = idx === safeJudgeIdx
              const isDone = idx < safeJudgeIdx
              const accent = JUDGE_ACCENTS[idx % JUDGE_ACCENTS.length] ?? JUDGE_ACCENTS[0]
              return (
                <button
                  key={reply.castId}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  onClick={() => {
                    setJudgeStep({ key: turnKey, idx, manual: true })
                  }}
                  className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-pill border-2 px-3.5 py-1 font-display text-small font-extrabold transition-all duration-fast ${
                    isCurrent
                      ? `${accent.activePill} scale-105 shadow-stage`
                      : isDone
                        ? 'border-saved/70 bg-ink/85 text-saved hover:border-saved'
                        : 'border-cream/25 bg-ink/70 text-cream-dim hover:border-cream/60 hover:text-cream'
                  }`}
                >
                  {isCurrent && (
                    <span className="relative flex size-2" aria-hidden="true">
                      <span className="absolute inline-flex size-full animate-ping rounded-pill bg-current opacity-75 motion-reduce:animate-none" />
                      <span className="relative inline-flex size-2 rounded-pill bg-current" />
                    </span>
                  )}
                  <span>
                    {idx + 1}. {name}
                  </span>
                  {(isDone || (isCurrent && judgeStage !== 'speaking')) && (
                    <span
                      className={`rounded-pill px-2 py-0.5 font-display text-caption leading-none font-black tabular-nums ${
                        isCurrent ? 'bg-ink/90 text-marquee' : 'bg-saved/20 text-saved'
                      }`}
                    >
                      {judgePoints[idx] ?? 0}
                    </span>
                  )}
                  {isDone && <span aria-hidden="true">✓</span>}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Stage Cast — Spotlights the speaking judge, then returns focus to the lead judge for the final verdict */}
      <SceneCast
        stageId={stageId}
        actors={actors}
        speakerId={verdictRevealed ? (replies[0]?.castId ?? null) : (activeReply?.castId ?? null)}
        isSpeaking={isCastSpeaking && phase === 'verdict' && judgeStage === 'speaking'}
        getVoiceRmsLevel={getVoiceRmsLevel}
        closeUp={verdictRevealed && result.stamp === 'cap'}
        className="absolute inset-x-0 top-20 bottom-0"
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-2/5 bg-gradient-to-t from-ink to-transparent" />

      {/* Docked Score Paddles framing each judge beside/above their silhouette */}
      {phase === 'verdict' && replies.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-20">
          {replies.map((reply, idx) => {
            const isDockedHere = idx < safeJudgeIdx || (idx === safeJudgeIdx && paddleDocked)
            if (!isDockedHere) return null
            const isCurrent = idx === safeJudgeIdx
            const accent = JUDGE_ACCENTS[idx % JUDGE_ACCENTS.length] ?? JUDGE_ACCENTS[0]
            const slots =
              DOCKED_PADDLE_POSITIONS[Math.min(3, Math.max(1, replies.length)) as 1 | 2 | 3]
            const slot = slots[idx] ?? slots[slots.length - 1]
            if (!slot) return null

            return (
              <div
                key={reply.castId}
                className={`absolute transition-opacity duration-fast ${slot.posClass} ${
                  isCurrent || allJudgesDocked ? 'opacity-100' : 'opacity-85'
                }`}
              >
                <ScorePaddle
                  paddleId={reply.castId}
                  label={resolveCastName(reply.castId, castNamesById)}
                  badge={resolveCastName(reply.castId, castNamesById)}
                  badgeClass={accent.pill}
                  score={judgePoints[idx] ?? 0}
                  maxScore={judgeMax}
                  expanded={false}
                  tilt={slot.tilt}
                  reducedMotion={Boolean(reducedMotion)}
                />
              </div>
            )
          })}
        </div>
      )}

      {/* Giant Center-Screen Score Pop-Up that shrinks into the judge's side dock */}
      <AnimatePresence>
        {phase === 'verdict' && activeReply && paddleExpanded && (
          <motion.div
            key={`popup-backdrop-${judgePopupKey}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-ink/35 pb-24"
          >
            <ScorePaddle
              key={activeReply.castId}
              paddleId={activeReply.castId}
              label={t('stage.showtime.judgeScoreLabel')}
              badge={resolveCastName(activeReply.castId, castNamesById)}
              badgeClass={activeAccent.pill}
              score={judgePoints[safeJudgeIdx] ?? 0}
              maxScore={judgeMax}
              expanded
              reducedMotion={Boolean(reducedMotion)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Grand Full-Screen Verdict Stamp Finale — holds on screen then auto-advances */}
      <AnimatePresence>
        {verdictRevealed && (
          <VerdictStamp
            key={`grand-stamp-${stampRevealKey}`}
            tone={stampMeta.tone}
            headline={t(stampMeta.headlineKey)}
            subline={t(stampMeta.subKey)}
            meta={`${t('stage.showtime.finalScoreLabel')} ${Math.round(rolledTotalScore)} / ${roundScoreMax}`}
            expanded
            autoAdvanceMs={onNext ? VERDICT_HOLD_MS : undefined}
            reducedMotion={Boolean(reducedMotion)}
          />
        )}
      </AnimatePresence>

      {/* Center-Bottom: Reactions + Dialogue Card */}
      <div
        aria-live="polite"
        className="relative z-10 mx-auto mt-auto flex w-full max-w-4xl flex-col gap-2 pt-4 2xl:max-w-5xl"
      >
        {(reactions.length > 0 || (snipeRevealed && primarySnipe)) && (
          <div className="flex flex-wrap items-end gap-2">
            {reactions.slice(0, 6).map((r) => (
              <span
                key={r.id}
                className="inline-flex items-center gap-1 rounded-pill border-2 border-ink bg-marquee px-3 py-1 font-display text-label font-extrabold text-ink shadow-offset-onair"
              >
                <Sticker id={r.id} size="sm" /> x{r.count}
              </span>
            ))}
            {snipeRevealed && primarySnipe && (
              <div className="rounded-pill border-3 border-ink bg-marquee px-4 py-1 font-display text-label font-black text-ink shadow-offset-onair">
                {t('stage.showtime.snipedBanner', {
                  bonus: primarySnipe.bonusPoints,
                  juror: jurorNamesById[primarySnipe.thrownByPlayerId] ?? t('roles.jury'),
                })}
              </div>
            )}
          </div>
        )}

        <div
          className={`rounded-card border-3 bg-paper p-4 text-ink shadow-stage transition-colors duration-fast ${
            phase === 'verdict' ? activeAccent.border : 'border-marquee'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded-pill px-3.5 py-0.5 font-display text-small font-extrabold ${
                phase === 'verdict' ? activeAccent.pill : 'bg-marquee text-ink'
              }`}
            >
              {phase === 'verdict' && activeReply
                ? t('stage.showtime.judgeStep', {
                    current: safeJudgeIdx + 1,
                    total: replies.length,
                    castName: resolveCastName(activeReply.castId, castNamesById),
                  })
                : t('stage.showtime.excuseBy', { defendantName })}
            </span>

            {allJudgesDocked && (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <ScoreReceipt items={receiptItems} />
                {result.challengeBonus === 0 && (
                  <motion.span
                    initial={reducedMotion ? false : { y: 6, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    className="rounded-pill border-2 border-ink bg-ink-soft px-3 py-0.5 font-display text-small font-black text-cream"
                  >
                    {t('stage.showtime.challengeMissed')}
                  </motion.span>
                )}
              </div>
            )}
          </div>

          {phase === 'verdict' && activeReply && (
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={activeReply.castId}
                initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: 0.14 }}
                className="mt-2.5 break-words font-display text-heading font-black text-ink max-sm:text-body 2xl:text-display"
              >
                “{activeReply.line}”
              </motion.p>
            </AnimatePresence>
          )}

          <div className="mt-3 max-h-32 overflow-y-auto rounded-md bg-ink px-3.5 py-2.5 text-cream">
            {phase === 'verdict' && (
              <p className="font-display text-caption font-bold text-marquee">
                {t('stage.showtime.excuseBy', { defendantName })}
              </p>
            )}
            <p
              className={`mt-0.5 break-words ${
                phase === 'excuse'
                  ? 'font-display text-heading font-bold max-sm:text-body 2xl:text-display'
                  : 'text-body 2xl:text-lead'
              }`}
            >
              {spoken.length === 0 ? (
                t('stage.showtime.unheard')
              ) : (
                <>
                  “
                  {spoken.map(({ start, text, mark }) =>
                    mark === 'none' ? (
                      <span key={start}>{text}</span>
                    ) : (
                      <mark
                        key={start}
                        className={`rounded-sm px-1 font-bold ${
                          mark === 'banned' ? 'bg-onair text-cream' : 'bg-saved text-ink'
                        }`}
                      >
                        {text}
                      </mark>
                    ),
                  )}
                  ”
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Score Chips (with ??? Mystery Reveal) + Next Judge / Next Defendant CTA */}
      <footer className="relative z-10 mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {scoreChips.map((chip) => (
            <span
              key={chip.playerId}
              className={`rounded-pill border-2 border-ink px-3 py-1 font-display text-label font-extrabold ${
                chip.mysteryHidden
                  ? 'bg-ink-soft text-marquee'
                  : chip.active
                    ? 'bg-logic text-cream'
                    : 'bg-marquee text-ink'
              }`}
            >
              {chip.displayName} {formatScoreChipValue(chip)}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-small text-cream-dim">
            {t('stage.showtime.footerMeta', {
              defendantName,
              seat: defendantSeat,
              seconds: durationSeconds.toFixed(1),
            })}
          </span>
          {hasMoreJudges ? (
            <button
              type="button"
              onClick={handleAdvanceJudge}
              className="min-h-11 cursor-pointer rounded-pill border-3 border-ink bg-marquee px-5 py-2 font-display text-label font-extrabold text-ink shadow-offset-onair transition-transform duration-fast ease-pop motion-reduce:transition-none hover:-translate-y-0.5 focus-visible:outline-4 focus-visible:outline-cream active:translate-x-press active:translate-y-press active:shadow-none"
            >
              {t('stage.showtime.nextJudgeCta')}
            </button>
          ) : (
            onNext && (
              <button
                type="button"
                onClick={onNext}
                className="min-h-11 cursor-pointer rounded-pill border-3 border-ink bg-saved px-5 py-2 font-display text-label font-extrabold text-ink shadow-offset-marquee transition-transform duration-fast ease-pop motion-reduce:transition-none hover:-translate-y-0.5 focus-visible:outline-4 focus-visible:outline-cream active:translate-x-press active:translate-y-press active:shadow-none"
              >
                {t('stage.showtime.nextCta')}
              </button>
            )
          )}
        </div>
      </footer>
    </motion.section>
  )
}
