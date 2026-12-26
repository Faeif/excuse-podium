import type { SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Redirect, useParams } from 'wouter'
import { loginPath } from '../features/entry/returnPath.ts'
import { Bag } from '../features/solo/Bag.tsx'
import { MapDialog } from '../features/solo/PlaceMap.tsx'
import { MyPhone } from '../features/solo/phone/MyPhone.tsx'
import { SoloAnswer } from '../features/solo/SoloAnswer.tsx'
import { SoloEnding } from '../features/solo/SoloEnding.tsx'
import { StoryTeller } from '../features/solo/StoryTeller.tsx'
import { storyPath } from '../features/solo/storyPath.ts'
import { bagOf, metSoFar, type SoloGame, useSoloGame } from '../features/solo/useSoloGame.ts'
import { Curtain } from '../ui/Curtain.tsx'
import { Button, buttonClass, StageFrame } from '../ui/index.ts'

export function SoloPlayPage() {
  const { id } = useParams<{ id: string }>()
  return <SoloPlayer key={id} id={id} home={storyPath(id)} />
}

interface SoloPlayerProps {
  id: string
  /** Where leaving goes. */
  home: string
  /** A creator trying their own unpublished story. */
  isDraft?: boolean
}

export function SoloPlayer({ id, home, isDraft = false }: SoloPlayerProps) {
  const { t } = useTranslation('solo')
  const solo = useSoloGame(id, isDraft)
  const { game, restart } = solo

  if (game.status === 'playing' || game.status === 'loading') {
    return (
      <>
        <Curtain label={t('loading')} isOpen={game.status === 'playing'} />
        {game.status === 'playing' && (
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
}: Required<SoloPlayerProps> & {
  game: Extract<SoloGame, { status: 'playing' }>
  solo: ReturnType<typeof useSoloGame>
}) {
  const { t } = useTranslation('solo')
  const { restart, decide, readTo, find, note } = solo
  const { turn, beat, past, sending, newEnding } = game
  const { next, state } = turn
  const [talksOutLoud, setTalksOutLoud] = useState(false)
  const [isMapOpen, setMapOpen] = useState(false)
  /** Held up for this answer only. */
  const [held, setHeld] = useState<{ id: string | undefined; turn: SoloTurnResponse }>()
  const show = (id: string | undefined) => setHeld({ id, turn })
  const walk = (to: string) => decide({ kind: 'walk', to })
  const map = next.kind === 'answer' ? next.map : undefined
  const listener = next.kind === 'answer' ? next.say?.to : undefined
  return (
    <StoryTeller
      turn={turn}
      beat={beat}
      past={past}
      onReadTo={readTo}
      onFind={find}
      carried={(what, onClose, search) => {
        if (what === 'phone') {
          const met = metSoFar(game)
          const known = { ...turn, cast: turn.cast.filter((person) => met.has(person.id)) }
          return (
            <MyPhone storyId={id} turn={known} onNoted={note} onWalk={walk} onClose={onClose} />
          )
        }
        if (what === 'map') return map && <MapDialog places={map} onWalk={walk} onClose={onClose} />
        return (
          <Bag
            turn={turn}
            onUse={search}
            onShow={listener ? { to: listener, show } : undefined}
            onClose={onClose}
          />
        )
      }}
      home={home}
      verdict={<Verdict turn={turn} />}
      ending={
        next.kind === 'ending' && (
          <SoloEnding
            storyId={id}
            home={home}
            isDraft={isDraft}
            ending={next}
            isNew={newEnding}
            onRestart={restart}
          />
        )
      }
    >
      {(voice, search) =>
        next.kind === 'answer' && (
          <>
            {sending === 'failed' && (
              <p role="alert" className="text-body text-onair">
                {t('sendFailed')}
              </p>
            )}
            <SoloAnswer
              meters={turn.meters}
              key={`${state.nodeId}-${state.talk?.said.length ?? 0}`}
              story={{ id, version: state.version }}
              answer={next}
              sending={sending === 'yes'}
              evidence={bagOf(turn)}
              shown={held?.turn.state.nodeId === state.nodeId ? held.id : undefined}
              onShow={show}
              onSearch={() => search()}
              onMap={() => setMapOpen(true)}
              onDeal={(deal) => {
                voice.hush()
                decide({ kind: 'deal', deal })
              }}
              handsFree={talksOutLoud && state.talk !== undefined && !voice.isSpeaking}
              onListening={voice.setListening}
              onPick={(option) => {
                voice.hush()
                decide({ kind: 'choice', option })
              }}
              onSay={(text, spoken, shown) => {
                voice.hush()
                setTalksOutLoud(spoken)
                voice.think(next.say?.thinking)
                decide({ kind: 'say', text, ...(shown && { show: shown }) })
                setHeld(undefined)
              }}
            />
            {isMapOpen && map && (
              <MapDialog places={map} onWalk={walk} onClose={() => setMapOpen(false)} />
            )}
          </>
        )
      }
    </StoryTeller>
  )
}

/** Tells the player whether their own words worked and which rule decided it. */
function Verdict({ turn }: { turn: SoloTurnResponse }) {
  const { t } = useTranslation('solo')
  const { verdict } = turn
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
