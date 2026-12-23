import type { SoloTurnResponse } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type SoloMove, sendSoloMove } from './soloApi.ts'
import { dropSoloTurn, readSoloSave, saveSoloTurn } from './soloSave.ts'

export type SoloGame =
  | { status: 'loading' | 'missing' | 'failed' }
  | {
      status: 'playing'
      turn: SoloTurnResponse
      beat: number
      sending: 'no' | 'yes' | 'failed'
      newEnding: boolean
    }

type Decision = { kind: 'choice'; option: number } | { kind: 'say'; text: string }

/** The player knows what they just said, so the story picks up at the reaction to it. */
const firstBeat = ({ beats }: SoloTurnResponse) => (beats[0]?.who === 'you' ? 1 : 0)

function resumed(id: string): SoloGame {
  const { turn } = readSoloSave(id)
  if (!turn) return { status: 'loading' }
  return { status: 'playing', turn, beat: turn.beats.length - 1, sending: 'no', newEnding: false }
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
      setGame(
        turn
          ? {
              status: 'playing',
              turn,
              beat: firstBeat(turn),
              sending: 'no',
              newEnding: !isDraft && saveSoloTurn(id, turn),
            }
          : { status: 'missing' },
      )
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

  const readTo = (beat: number) => {
    if (game.status === 'playing') setGame({ ...game, beat })
  }

  return { game, restart, decide, readTo }
}
