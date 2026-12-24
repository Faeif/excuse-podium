import type { SoloBeat, SoloTurnResponse } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type SoloMove, sendSoloMove } from './soloApi.ts'
import { dropSoloTurn, readSoloSave, saveSoloTurn } from './soloSave.ts'

/** A line that has been on stage; no name means the narrator. */
export interface PastLine {
  isYou: boolean
  name: string | undefined
  say: string
}

export type SoloGame =
  | { status: 'loading' | 'missing' | 'failed' | 'adults' }
  | {
      status: 'playing'
      turn: SoloTurnResponse
      beat: number
      /** What was said in the turns before this one. */
      past: PastLine[]
      sending: 'no' | 'yes' | 'failed'
      newEnding: boolean
    }

type Decision = { kind: 'choice'; option: number } | { kind: 'say'; text: string }

/** The player knows what they just said, so the story picks up at the reaction to it. */
const firstBeat = ({ beats }: SoloTurnResponse) => (beats[0]?.who === 'you' ? 1 : 0)

const toPast = ({ who, say }: SoloBeat, { cast }: SoloTurnResponse): PastLine => ({
  isYou: who === 'you',
  name: cast.find(({ id }) => id === who)?.name,
  say: say.replaceAll('*', ''),
})

/** Everything said so far, the line on stage included. */
export const linesSoFar = (turn: SoloTurnResponse, beat: number, past: PastLine[]) => [
  ...past,
  ...turn.beats.slice(0, beat + 1).map((line) => toPast(line, turn)),
]

function resumed(id: string): SoloGame {
  const { turn } = readSoloSave(id)
  if (!turn) return { status: 'loading' }
  const beat = turn.beats.length - 1
  return { status: 'playing', turn, beat, past: [], sending: 'no', newEnding: false }
}

/** A draft keeps changing, so it always starts over and leaves nothing on the device. */
export function useSoloGame(id: string, isDraft = false) {
  const { i18n } = useTranslation()
  const locale = normalizeLocale(i18n.language)
  const [game, setGame] = useState<SoloGame>(() => (isDraft ? { status: 'loading' } : resumed(id)))

  const play = useCallback(
    async (move: SoloMove) => {
      const turn = await sendSoloMove(id, { locale, move })
      if (!turn && !isDraft) dropSoloTurn(id)
      if (!turn) return setGame({ status: 'missing' })
      if (turn === 'adults') return setGame({ status: 'adults' })
      const newEnding = !isDraft && saveSoloTurn(id, turn)
      setGame((before) => ({
        status: 'playing',
        turn,
        beat: firstBeat(turn),
        past:
          move.kind !== 'start' && before.status === 'playing'
            ? linesSoFar(before.turn, before.turn.beats.length, before.past)
            : [],
        sending: 'no',
        newEnding,
      }))
    },
    [id, locale, isDraft],
  )

  const restart = useCallback(() => {
    setGame({ status: 'loading' })
    play({ kind: 'start', ...(isDraft && { draft: true }) }).catch(() =>
      setGame({ status: 'failed' }),
    )
  }, [play, isDraft])

  useEffect(() => {
    if (isDraft || !readSoloSave(id).turn) restart()
  }, [id, isDraft, restart])

  const decide = (decision: Decision) => {
    if (game.status !== 'playing' || game.sending === 'yes') return
    setGame({ ...game, sending: 'yes' })
    play({ ...decision, state: game.turn.state }).catch(() =>
      setGame({ ...game, sending: 'failed' }),
    )
  }

  const readTo = useCallback((beat: number) => {
    setGame((now) => (now.status === 'playing' ? { ...now, beat } : now))
  }, [])

  return { game, restart, decide, readTo }
}
