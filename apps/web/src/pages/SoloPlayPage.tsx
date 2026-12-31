import type { SoloTurnResponse, SoloWatchHeckle, SoloWatchSyncRequest } from '@ep/contracts'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Redirect, useParams, useSearchParams } from 'wouter'
import { pickLocale } from '../components/StageLorePanels.tsx'
import { useCatalog } from '../features/catalog/useCatalog.ts'
import { loginPath } from '../features/entry/returnPath.ts'
import { SagaPlayStage } from '../features/saga/SagaPlayStage.tsx'
import { fetchSagaSpec, type PublicSagaSpec } from '../features/saga/sagaApi.ts'
import { Bag } from '../features/solo/Bag.tsx'
import { startSoloWatch, syncSoloWatch, watchStreamUrl } from '../features/solo/extrasApi.ts'
import { FlyingWords } from '../features/solo/FlyingWords.tsx'
import { NewsBanner } from '../features/solo/NewsBanner.tsx'
import { MapDialog } from '../features/solo/PlaceMap.tsx'
import { MyPhone } from '../features/solo/phone/MyPhone.tsx'
import { Recap } from '../features/solo/Recap.tsx'
import { lookableIn } from '../features/solo/SearchPlace.tsx'
import { SoloAnswer } from '../features/solo/SoloAnswer.tsx'
import { SoloEnding } from '../features/solo/SoloEnding.tsx'
import { StoryTeller } from '../features/solo/StoryTeller.tsx'
import { storyPath } from '../features/solo/storyPath.ts'
import { useBets } from '../features/solo/useBets.ts'
import {
  bagOf,
  bestExchange,
  metSoFar,
  nearNow,
  type SoloGame,
  useSoloGame,
} from '../features/solo/useSoloGame.ts'
import { Yesterday } from '../features/solo/Yesterday.tsx'
import { useSession } from '../lib/auth-client.ts'
import { readSavedPlayerName } from '../lib/storyFormat.ts'
import { useMoment } from '../stage/effects/moments.ts'
import { Curtain } from '../ui/Curtain.tsx'
import { Button, buttonClass, Pill, StageFrame } from '../ui/index.ts'

export function SoloPlayPage() {
  const { id } = useParams<{ id: string }>()
  const [params] = useSearchParams()
  const { i18n } = useTranslation()
  const { catalog } = useCatalog()
  const [sagaState, setSagaState] = useState<
    { status: 'checking' } | { status: 'saga'; saga: PublicSagaSpec } | { status: 'classic' }
  >({ status: 'checking' })

  const locale = i18n.language || 'th'
  const forceSagaMode = params.get('mode') === 'saga'
  const isFlagshipSaga = id.startsWith('saga-')

  useEffect(() => {
    let active = true
    const catalogItem = catalog?.items.find((it) => it.id === id)
    const isNativeClassic = id.startsWith('uw-') || id.startsWith('ep') || /^s\d{2}-/.test(id)
    // Preserve native SoloPlayer renderers (stickman-2d, blocky-3d, pixel-2d, classic interactive tools)
    // for Unchained Worlds and Classic Episodes unless the player explicitly opts into ?mode=saga.
    const shouldCheckSaga = forceSagaMode || isFlagshipSaga || (!isNativeClassic && !catalogItem)
    if (!shouldCheckSaga) {
      setSagaState({ status: 'classic' })
      return
    }
    setSagaState({ status: 'checking' })
    fetchSagaSpec(id, locale)
      .then((res) => {
        if (!active) return
        if (res?.saga && (forceSagaMode || isFlagshipSaga || res.storyKind === 'story')) {
          setSagaState({ status: 'saga', saga: res.saga })
        } else {
          setSagaState({ status: 'classic' })
        }
      })
      .catch(() => active && setSagaState({ status: 'classic' }))
    return () => {
      active = false
    }
  }, [id, locale, forceSagaMode, isFlagshipSaga, catalog])

  if (sagaState.status === 'checking') {
    return <Curtain label="" isOpen={false} />
  }
  if (sagaState.status === 'saga') {
    const item = catalog?.items.find((it) => it.id === id)
    const locEntry = item?.localized?.[i18n.language]
    const title =
      locEntry?.title ??
      (item
        ? pickLocale(i18n.language, item.titleTh, item.titleEn)
        : (sagaState.saga.eventGraph.nodes[0]?.title ?? id))
    return (
      <SagaPlayStage
        key={id}
        storyId={id}
        title={title}
        saga={sagaState.saga}
        home={storyPath(id)}
      />
    )
  }
  return <SoloPlayer key={id} id={id} home={storyPath(id)} />
}

interface SoloPlayerProps {
  id: string
  /** Where leaving goes. */
  home: string
  /** A creator trying their own unpublished story. */
  isDraft?: boolean
  /** The ending of the part before that a creator wants to go on from. */
  after?: string | undefined
}

export function SoloPlayer({ id, home, isDraft = false, after }: SoloPlayerProps) {
  const { t } = useTranslation('solo')
  const solo = useSoloGame(id, isDraft, after)
  const { game, restart } = solo

  if (game.status === 'playing' || game.status === 'loading') {
    return (
      <>
        <Curtain label={t('loading')} isOpen={game.status === 'playing'} />
        {game.status === 'playing' && game.turn.recap && (
          <Recap
            recap={game.turn.recap}
            backdrop={game.turn.beats[0]?.place.backdrop}
            onBegin={solo.beginPart}
          />
        )}
        {game.status === 'playing' && !game.turn.recap && game.turn.asked && (
          <Yesterday turn={game.turn} asked={game.turn.asked} onAnswer={solo.answerBefore} />
        )}
        {game.status === 'playing' && !game.turn.recap && !game.turn.asked && (
          <Playing id={id} home={home} isDraft={isDraft} game={game} solo={solo} />
        )}
      </>
    )
  }
  if (game.status === 'signedOut') {
    const here = `${window.location.pathname}${window.location.search}`
    return <Redirect to={loginPath(here)} replace />
  }
  return (
    <StageFrame>
      <div role="status" className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="font-display text-title font-bold text-cream">{t(game.status)}</p>
        {game.status === 'failed' && <Button onClick={restart}>{t('retry')}</Button>}
        {game.status === 'adults' && (
          <Link href={home} className={buttonClass()}>
            {t('adultsAsk')}
          </Link>
        )}
        {game.status === 'locked' && (
          <Link href={home} className={buttonClass()}>
            {t('parts.see')}
          </Link>
        )}
        {game.status === 'missing' && (
          <Link href={isDraft ? home : '/episodes'} className={buttonClass()}>
            {t(isDraft ? 'draft.back' : 'browse')}
          </Link>
        )}
      </div>
    </StageFrame>
  )
}

function Playing({
  id,
  home,
  isDraft,
  game,
  solo,
}: Required<Omit<SoloPlayerProps, 'after'>> & {
  game: Extract<SoloGame, { status: 'playing' }>
  solo: ReturnType<typeof useSoloGame>
}) {
  const { t } = useTranslation('solo')
  const { data: session } = useSession()
  const { restart, decide, readTo, find, note, arrange, placeBets } = solo
  const { turn, beat, past, sending, newEnding } = game
  const { next, state } = turn
  const [talksOutLoud, setTalksOutLoud] = useState(false)
  const [isMapOpen, setMapOpen] = useState(false)
  const [watchRoom, setWatchRoom] = useState<{
    code: string
    token: string
    viewers: number
    copied: boolean
    heckles: SoloWatchHeckle[]
  } | null>(null)
  /** Held up for this answer only. */
  const [held, setHeld] = useState<{ id: string | undefined; turn: SoloTurnResponse }>()
  /** The words in the air. */
  const [thrown, setThrown] = useState<string>()
  const show = (id: string | undefined) => setHeld({ id, turn })
  const act = (move: Exclude<Parameters<typeof decide>[0], { kind: 'say' }>) => {
    setThrown(undefined)
    decide(move)
  }
  const openDoor = (thing: string) => act({ kind: 'door', thing })
  const walk = (to: string) => act({ kind: 'walk', to })
  const map = next.kind === 'answer' ? next.map : undefined
  const listener = next.kind === 'answer' ? next.say?.to : undefined
  const met = metSoFar(game)
  const everybody = metSoFar({ ...game, beat: turn.beats.length - 1 })
  const known = { ...turn, cast: turn.cast.filter((person) => met.has(person.id)) }
  const { news, tell, read, hide } = useBets(id, turn, [...everybody], placeBets)
  const near = nearNow(game)
  const landing = turn.verdict ? (turn.verdict.believed ? 'believed' : 'doubted') : 'heard'
  // The group knows who is here, so it stays quiet until the player has met them all.
  const isHere = beat >= turn.beats.length - 1
  const listenerId = next.kind === 'answer' ? next.say?.id : undefined
  const currentBeat = turn.beats[Math.min(beat, Math.max(0, turn.beats.length - 1))]
  const currentSpeaker = turn.cast.find((c) => c.id === currentBeat?.who)

  const buildWatchPayload = (): SoloWatchSyncRequest => ({
    storyId: id,
    title: turn.title.slice(0, 100),
    ...(readSavedPlayerName() && { playerName: readSavedPlayerName()?.slice(0, 24) }),
    backdrop: currentBeat?.place.backdrop ?? 'backdrop.classroom-r301',
    ...(currentSpeaker?.name && { speakerName: currentSpeaker.name.slice(0, 60) }),
    ...(currentSpeaker?.portrait && { speakerPortrait: currentSpeaker.portrait }),
    line: (currentBeat?.say ?? '').slice(0, 320),
    ...(next.kind === 'answer' && { prompt: next.prompt.slice(0, 320) }),
    meters: turn.meters.slice(0, 3).map((m) => ({
      label: m.label.slice(0, 60),
      value: Math.round(m.value),
      goal: Math.round(m.goal),
    })),
    ...(next.kind === 'ending' && { endingTitle: next.title.slice(0, 100) }),
  })

  async function toggleWatch() {
    if (watchRoom) {
      setWatchRoom(null)
      return
    }
    try {
      const started = await startSoloWatch(buildWatchPayload())
      const url = `${window.location.origin}/watch/${started.code}`
      const copied = await navigator.clipboard
        .writeText(url)
        .then(() => true)
        .catch(() => false)
      setWatchRoom({
        code: started.code,
        token: started.watchToken,
        viewers: started.state.viewers,
        copied,
        heckles: [],
      })
    } catch {
      // keep gameplay unaffected if watch creation fails
    }
  }

  const watchCode = watchRoom?.code
  useEffect(() => {
    if (!watchCode) return
    const es = new EventSource(watchStreamUrl(watchCode, 'host'))
    es.addEventListener('watch.heckle', (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as { heckle: SoloWatchHeckle }
      setWatchRoom((prev) =>
        prev ? { ...prev, heckles: [...prev.heckles, payload.heckle].slice(-3) } : prev,
      )
    })
    es.addEventListener('watch.viewers', (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as { viewers: number }
      setWatchRoom((prev) => (prev ? { ...prev, viewers: payload.viewers } : prev))
    })
    return () => {
      es.close()
    }
  }, [watchCode])

  // biome-ignore lint/correctness/useExhaustiveDependencies: sync on beat/turn changes while watching
  useEffect(() => {
    if (!watchRoom) return
    void syncSoloWatch(watchRoom.code, watchRoom.token, buildWatchPayload()).catch(() => undefined)
  }, [watchRoom?.code, beat, turn])

  const hereUrl = `${window.location.pathname}${window.location.search}`
  const isGuestPreview = !session?.user && Boolean(turn.preview)
  const isPreviewGate = !session?.user && Boolean(turn.preview?.requiresSignIn) && isHere

  return (
    <StoryTeller
      turn={turn}
      beat={beat}
      past={past}
      onReadTo={readTo}
      onFind={find}
      hudExtra={
        <>
          {isGuestPreview && <Pill tone="marquee">{t('preview.badge')}</Pill>}
          {!isDraft && !isGuestPreview && (
            <Button
              variant={watchRoom ? 'danger' : 'secondary'}
              size="sm"
              onClick={() => void toggleWatch()}
            >
              {watchRoom
                ? watchRoom.copied
                  ? t('watch.copied')
                  : t('watch.live', { count: watchRoom.viewers })
                : t('watch.invite')}
            </Button>
          )}
        </>
      }
      overlay={
        watchRoom && watchRoom.heckles.length > 0 ? (
          <aside
            aria-live="polite"
            className="pointer-events-none fixed right-3 bottom-24 z-30 flex max-w-xs flex-col gap-2"
          >
            {watchRoom.heckles.map((item) => (
              <p
                key={item.id}
                className="rounded-pill border-2 border-ink bg-marquee px-3 py-1.5 font-display text-small font-black text-ink shadow-stage"
              >
                {item.name}: {item.text}
              </p>
            ))}
          </aside>
        ) : null
      }
      carried={(what, onClose, search) => {
        if (what === 'phone') {
          const putAway = () => {
            read()
            onClose()
          }
          return (
            <MyPhone
              storyId={id}
              turn={known}
              isGroupFirst={news.count > 0}
              onNoted={note}
              onBets={placeBets}
              onWalk={walk}
              onClose={putAway}
            />
          )
        }
        if (what === 'map') return map && <MapDialog places={map} onWalk={walk} onClose={onClose} />
        return (
          <Bag
            turn={turn}
            onUse={search}
            onActivate={(item) => act({ kind: 'use-item', item })}
            onShow={listener ? { to: listener, show } : undefined}
            onClose={onClose}
          />
        )
      }}
      news={{
        count: isHere ? news.count : 0,
        show: (open) => (
          <NewsBanner latest={isHere ? news.latest : undefined} onOpen={open} onGone={hide} />
        ),
      }}
      home={home}
      verdict={<Verdict key={turn.beats.length} turn={turn} />}
      onOpenDoor={openDoor}
      flying={<FlyingWords text={sending === 'yes' ? thrown : undefined} landing={landing} />}
      ending={
        next.kind === 'ending' && (
          <SoloEnding
            storyId={id}
            storyTitle={turn.title}
            backdrop={currentBeat?.place.backdrop}
            version={state.version}
            home={home}
            isDraft={isDraft}
            ending={next}
            isNew={newEnding}
            onRestart={restart}
            shared={bestExchange(game)}
            cast={known.cast}
          />
        )
      }
    >
      {(voice, search) =>
        isPreviewGate ? (
          <section
            aria-labelledby="preview-gate-heading"
            className="flex w-full max-w-xl flex-col items-center gap-3 rounded-card border-3 border-marquee bg-ink-soft p-5 text-center shadow-stage"
          >
            <Pill tone="marquee">{t('preview.badge')}</Pill>
            <h2 id="preview-gate-heading" className="font-display text-title font-black text-cream">
              {t('preview.heading')}
            </h2>
            <p className="text-body text-cream-dim">{t('preview.body')}</p>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              <Link href={loginPath(hereUrl)} className={buttonClass('primary', 'lg')}>
                {t('preview.signIn')}
              </Link>
              <Button size="lg" variant="secondary" onClick={restart}>
                {t('preview.replay')}
              </Button>
            </div>
          </section>
        ) : (
          next.kind === 'answer' && (
            <>
              {sending === 'failed' && (
                <p role="alert" className="text-body text-onair">
                  {t('sendFailed')}
                </p>
              )}
              <SoloAnswer
                meters={turn.meters}
                near={turn.cast.filter((one) => near.includes(one.id) && one.id !== listenerId)}
                whispering={{ storyId: id, turn, onPact: arrange, onVoice: voice.think }}
                key={`${state.nodeId}-${state.talk?.said.length ?? 0}`}
                story={{ id, version: state.version }}
                answer={next}
                sending={sending === 'yes'}
                evidence={bagOf(turn)}
                widgets={turn.widgets}
                shown={held?.turn.state.nodeId === state.nodeId ? held.id : undefined}
                onShow={show}
                onSearch={() => search()}
                canSearch={lookableIn(turn.beats.at(-1)?.place).length > 0}
                onMap={() => setMapOpen(true)}
                onDeal={(deal) => {
                  voice.hush()
                  act({ kind: 'deal', deal })
                }}
                handsFree={talksOutLoud && state.talk !== undefined && !voice.isSpeaking}
                onListening={voice.setListening}
                onPick={(option) => {
                  voice.hush()
                  act({ kind: 'choice', option })
                }}
                onInput={(text, triesUsed) => {
                  voice.hush()
                  act({ kind: 'input', text, triesUsed })
                }}
                onSlider={(value) => {
                  voice.hush()
                  act({ kind: 'slider', value })
                }}
                onEvidence={(item) => {
                  voice.hush()
                  act({ kind: 'evidence', item })
                }}
                onMinigame={(outcome, score) => {
                  voice.hush()
                  act({ kind: 'minigame', outcome, ...(score !== undefined && { score }) })
                }}
                onSay={(text, spoken, shown) => {
                  voice.hush()
                  setTalksOutLoud(spoken)
                  voice.think(next.say?.thinking)
                  tell(text)
                  setThrown(text)
                  decide({ kind: 'say', text, near, ...(shown && { show: shown }) })
                  setHeld(undefined)
                }}
              />
              {isMapOpen && map && (
                <MapDialog places={map} onWalk={walk} onClose={() => setMapOpen(false)} />
              )}
            </>
          )
        )
      }
    </StoryTeller>
  )
}

/** Tells the player whether their own words worked and which rule decided it. */
function Verdict({ turn }: { turn: SoloTurnResponse }) {
  const { t } = useTranslation('solo')
  const { verdict } = turn
  const perform = useMoment()
  const outcome = verdict && (verdict.believed ? 'believed' : 'doubted')
  useEffect(() => {
    if (outcome) perform(outcome)
  }, [outcome, perform])
  if (!verdict) return null
  return (
    <motion.p
      role="status"
      initial={{ scale: 1.8, rotate: 6, opacity: 0 }}
      animate={{ scale: 1, rotate: -2, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 460, damping: 20 }}
      className={`rounded-md border-3 border-ink px-4 py-2 font-display text-lead font-black ${verdict.believed ? 'bg-saved text-ink' : 'bg-onair text-cream'}`}
    >
      {verdict.believed
        ? t(verdict.word ? 'believedWord' : 'believed', { word: verdict.word })
        : t(`doubted.${verdict.reason ?? 'not-convincing'}`, { word: verdict.word })}
    </motion.p>
  )
}
