import { hasAsset } from '@ep/assets'
import type { RoomSnapshot, TurnResponse } from '@ep/contracts'
import { motion as motionTokens, space } from '@ep/tokens'
import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { situationText, type stageViewFor } from '../../content.ts'
import type { FakeDisplayPhase } from '../../lib/fakeRoom.ts'
import type { RoomStreamState } from '../../lib/sse.ts'
import { ShowtimeStage } from '../../stage/ShowtimeStage.tsx'
import { Card } from '../../ui/Card.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { CapFloodBanner } from '../party-extras/CapFloodBanner.tsx'
import { type ResultsHost, ResultsStage } from '../results/ResultsStage.tsx'
import { RoomClosed } from '../results/RoomClosed.tsx'
import { RunoffStage } from '../results/RunoffStage.tsx'
import { RoomStoryStage } from '../room-story/RoomStoryStage.tsx'
import type { useRoomStory } from '../room-story/useRoomStory.ts'
import { StageShell } from './BroadcastChrome.tsx'
import { ChallengeStage } from './Challenge.tsx'
import { Eyecatch } from './Eyecatch.tsx'
import { EyecatchStage } from './EyecatchStage.tsx'
import { JudgesThinking } from './JudgesThinking.tsx'
import { PrepStage } from './Prep.tsx'
import { RecordingStage } from './RecordingStage.tsx'
import { SabotageStage } from './Sabotage.tsx'
import { TwistStage } from './Twist.tsx'
import type { RoomDirector, RoomShowState } from './useRoomShow.ts'

/** What only the host may do from the stage; everyone else just watches it. */
export type StageHost = ResultsHost & {
  skip?: () => void
  toResults?: () => void
}

export type RoomStageProps = {
  stageId: string
  stageView: ReturnType<typeof stageViewFor>
  snapshot: RoomSnapshot | null
  activePhase: FakeDisplayPhase
  liveStream: RoomStreamState
  turnResult: TurnResponse | null | undefined
  turnResultsBySeat: Record<number, TurnResponse>
  direction: RoomDirector
  show: RoomShowState
  tale: ReturnType<typeof useRoomStory>
  lobby: ReactNode
  host?: StageHost | undefined
  fakeMode?: boolean
  onFakePhase?: ((phase: FakeDisplayPhase) => void) | undefined
  onFakeNext?: (() => void) | undefined
}

/** Everything a room sees on stage, from the opening to the winner, on whatever screen shows it. */
export function RoomStage({
  stageId,
  stageView,
  snapshot,
  activePhase,
  liveStream,
  turnResult,
  turnResultsBySeat,
  direction: { cues, director, onSerialComplete },
  show,
  tale,
  lobby,
  host,
  fakeMode = false,
  onFakePhase,
  onFakeNext,
}: RoomStageProps) {
  const { t } = useTranslation()
  const { t: tCards } = useTranslation('cards')
  const reducedMotion = useReducedMotion()
  const situation = snapshot ? situationText(snapshot) : undefined
  const activeSeat = snapshot?.activeDefendantSeat ?? null

  return (
    <>
      <Eyecatch
        key={cues.serial?.event.seq}
        visible={!fakeMode && !snapshot?.recordingWindow && cues.serial?.kind === 'phase'}
        stageId={stageView?.spec.id ?? stageId}
        title={stageView?.text.title ?? t('app.name')}
        subtitle={
          activePhase === 'TWIST' ? tCards('phase.TWIST') : (situation ?? stageView?.text.tagline)
        }
        onComplete={onSerialComplete}
      />

      {!snapshot?.recordingWindow && cues.serial?.kind === 'score' && !show.scoreHeld && (
        <motion.div
          key={`score-${cues.serial.event.seq}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 0] }}
          transition={{ duration: Number.parseFloat(motionTokens.normal) / 1000 }}
          onAnimationComplete={onSerialComplete}
        >
          <Card variant="stage">{cues.serial.event.result.aiScore}</Card>
        </motion.div>
      )}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 flex flex-wrap items-center justify-center gap-3 overflow-hidden"
      >
        {!snapshot?.recordingWindow &&
          cues.parallel.map((cue) => (
            <motion.div
              key={cue.event.seq}
              initial={{ opacity: 0 }}
              animate={
                reducedMotion
                  ? { opacity: [0, 1, 0] }
                  : { opacity: [0, 1, 0], y: [space.press, 0, `-${space.press}`] }
              }
              transition={{ duration: Number.parseFloat(motionTokens.normal) / 1000 }}
              onAnimationComplete={() => director.finishParallel(cue.event.seq)}
            >
              {cue.kind === 'card' ? (
                <Card variant="paper">{cue.event.card.word}</Card>
              ) : hasAsset(cue.event.stickerId) ? (
                <Sticker id={cue.event.stickerId} size="lg" />
              ) : null}
            </motion.div>
          ))}
      </div>

      {activePhase === 'SHOWTIME' || (fakeMode && activePhase === 'RECORD') ? (
        <div className="relative flex flex-1">
          {!snapshot?.recordingWindow && turnResult && (
            <div className="absolute inset-x-0 top-20 z-20 flex justify-center px-4">
              <CapFloodBanner
                capCount={liveStream.voteTalliesBySeat[String(turnResult.seat)]?.capCount ?? 0}
              />
            </div>
          )}
          {!snapshot?.recordingWindow && turnResult && (
            <ShowtimeStage
              stageId={stageView?.spec.id}
              createdEpisode={snapshot?.customEpisode}
              stageTitle={stageView?.text.title ?? t('app.name')}
              defendantName={
                snapshot?.players.find((p) => p.seat === turnResult.seat)?.displayName ??
                snapshot?.players[1]?.displayName ??
                t('pages.hostRoom.defaultDefendant')
              }
              defendantAvatarId={
                snapshot?.players.find((p) => p.seat === turnResult.seat)?.avatarId ??
                snapshot?.players[1]?.avatarId
              }
              defendantSeat={turnResult.seat}
              durationSeconds={snapshot?.rules.seconds.record ?? 15}
              believabilityPole={snapshot?.believabilityPole ?? 24}
              phase={show.verdictShown ? 'verdict' : 'excuse'}
              result={turnResult}
              isCastSpeaking={fakeMode ? true : show.liveCastSpeaking}
              holdWhileSpeaking={fakeMode ? false : show.liveCastSpeaking}
              onActiveJudgeChange={show.setActiveJudgeIdx}
              getVoiceRmsLevel={fakeMode ? undefined : show.getVoiceRmsLevel}
              scoreChips={(snapshot?.scores ?? []).map((s, idx) => {
                const player = snapshot?.players.find((p) => p.id === s.playerId)
                const active = player?.seat === turnResult.seat
                return {
                  playerId: s.playerId,
                  displayName:
                    player?.displayName ?? t('pages.hostRoom.defaultPlayer', { index: idx + 1 }),
                  totalScore: s.totalScore,
                  mysteryHidden: s.mysteryHidden || (active && !show.verdictShown),
                  active,
                }
              })}
              reactions={liveStream.reactions}
              onNext={fakeMode ? (onFakeNext ?? (() => onFakePhase?.('RESULTS'))) : host?.skip}
            />
          )}
          {!snapshot?.recordingWindow && !fakeMode && !turnResult && (
            <JudgesThinking
              stageTitle={stageView?.text.title}
              speaker={snapshot?.players.find(({ seat }) => seat === activeSeat)}
            />
          )}
          {snapshot?.recordingWindow && (
            <RecordingStage
              snapshot={{ ...snapshot, recordingWindow: snapshot.recordingWindow }}
              stageTitle={stageView?.text.title ?? t('app.name')}
              clockOffsetMs={fakeMode ? 0 : liveStream.clockOffsetMs}
            />
          )}
        </div>
      ) : tale.story && tale.telling ? (
        <RoomStoryStage
          key={`${tale.story.round}-${tale.isOpening}`}
          story={tale.story}
          turn={tale.telling}
          isOpening={tale.isOpening}
          onDone={() => {
            tale.close()
            if (tale.isOpening) host?.skip?.()
          }}
        />
      ) : activePhase === 'LOBBY' ? (
        lobby
      ) : snapshot && activePhase === 'SABOTAGE' ? (
        <SabotageStage
          snapshot={snapshot}
          stageTitle={stageView?.text.title ?? t('app.name')}
          clockOffsetMs={fakeMode ? 0 : liveStream.clockOffsetMs}
          canModerate={Boolean(host) || fakeMode}
          fakeMode={fakeMode}
          onNextFake={fakeMode ? () => onFakePhase?.('CHALLENGE') : undefined}
        />
      ) : snapshot && activePhase === 'PREP' ? (
        <PrepStage
          snapshot={snapshot}
          stageTitle={stageView?.text.title ?? t('app.name')}
          clockOffsetMs={fakeMode ? 0 : liveStream.clockOffsetMs}
          onNextFake={fakeMode ? () => onFakePhase?.('TWIST') : undefined}
        />
      ) : snapshot && activePhase === 'TWIST' ? (
        <TwistStage
          snapshot={snapshot}
          stageTitle={stageView?.text.title ?? t('app.name')}
          backdrop={stageView?.spec.backdrop}
          onSkip={host?.skip}
          clockOffsetMs={fakeMode ? 0 : liveStream.clockOffsetMs}
        />
      ) : snapshot && activePhase === 'CHALLENGE' ? (
        <ChallengeStage
          snapshot={snapshot}
          stageTitle={stageView?.text.title ?? t('app.name')}
          clockOffsetMs={fakeMode ? 0 : liveStream.clockOffsetMs}
          onNextFake={fakeMode ? () => onFakePhase?.('PREP') : undefined}
        />
      ) : snapshot && activePhase === 'RUNOFF' ? (
        <RunoffStage
          snapshot={snapshot}
          stageTitle={stageView?.text.title ?? t('app.name')}
          clockOffsetMs={fakeMode ? 0 : liveStream.clockOffsetMs}
          turnResultsBySeat={turnResultsBySeat}
          onAdvanceToResults={host?.toResults}
        />
      ) : snapshot && activePhase === 'RESULTS' ? (
        <ResultsStage
          snapshot={snapshot}
          stageTitle={stageView?.text.title ?? t('app.name')}
          turnResultsBySeat={turnResultsBySeat}
          host={host}
        />
      ) : snapshot && activePhase === 'EYECATCH' && stageView ? (
        <EyecatchStage
          stageView={stageView}
          situation={situation}
          excuseSeconds={snapshot.rules.seconds.record}
          onSkip={host?.skip}
        />
      ) : activePhase === 'CLOSED' ? (
        <RoomClosed stageTitle={stageView?.text.title} />
      ) : (
        <StageShell stageTitle={stageView?.text.title} showBackdrop>
          <div className="flex flex-col items-center gap-3 text-center">
            <h1 className="font-display text-hero font-black italic text-cream">
              {tCards(`phase.${activePhase}`)}
            </h1>
            {activePhase === 'LIVE' && (
              <p className="max-w-xl text-lead text-cream-dim">
                {t('pages.hostRoom.phaseLiveDesc')}
              </p>
            )}
          </div>
        </StageShell>
      )}
    </>
  )
}
