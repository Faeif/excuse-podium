import {
  type HeldItem,
  held,
  isInBag,
  SOLO_MEMORY_LIMITS,
  type SoloBeat,
  type SoloMemory,
  type SoloState,
  type SoloTurnResponse,
} from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { readSavedPlayerName } from '../../lib/storyFormat.ts'
import { forgetChats } from './phone/chatStore.ts'
import { type SoloMove, sendSoloMove } from './soloApi.ts'
import { dropSoloTurn, readSoloSave, saveSoloTurn } from './soloSave.ts'

const NAME_CHARS = SOLO_MEMORY_LIMITS.name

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

type Decision =
  | { kind: 'choice'; option: number }
  | { kind: 'say'; text: string; show?: string | undefined }
  | { kind: 'deal'; deal: string }
  | { kind: 'walk'; to: string }

/** The player knows what they just said, so the story picks up at the reaction to it. */
const firstBeat = ({ beats }: SoloTurnResponse) => (beats[0]?.who === 'you' ? 1 : 0)

const toPast = ({ who, say }: SoloBeat, { cast }: SoloTurnResponse): PastLine => ({
  isYou: who === 'you',
  name: cast.find(({ id }) => id === who)?.name,
  say,
})

/** Everything the player found or was given and still has, in the order they got it. */
export function bagOf({ found = [], items = [], beats, state }: SoloTurnResponse): HeldItem[] {
  const here = beats.flatMap(({ place }) => place.things ?? [])
  const lying = [...found, ...here].map(({ x, y, size, turn, flip, flat, hidden, ...item }) =>
    held(item),
  )
  const byId = new Map([...lying, ...items].map((item) => [item.id, item]))
  return state.clues.flatMap((id) => (isInBag(state, id) ? (byId.get(id) ?? []) : []))
}

/** What was found a moment ago may be all that a place or a deal was waiting for. */
export function opened(turn: SoloTurnResponse): SoloTurnResponse {
  const { next, state } = turn
  if (next.kind !== 'answer') return turn
  const isMet = (missing?: string[]) => missing?.every((id) => state.clues.includes(id)) ?? false
  const { deals, map } = next
  return {
    ...turn,
    next: {
      ...next,
      ...(deals && {
        deals: deals.map((deal) => ({ ...deal, canPay: deal.canPay || isMet(deal.missing) })),
      }),
      ...(map && {
        map: map.map((place) => ({ ...place, isOpen: place.isOpen || isMet(place.missing) })),
      }),
    },
  }
}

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
    forgetChats(id)
    play({ kind: 'start', ...(isDraft && { draft: true }) }).catch(() =>
      setGame({ status: 'failed' }),
    )
  }, [id, play, isDraft])

  useEffect(() => {
    if (isDraft || !readSoloSave(id).turn) restart()
  }, [id, isDraft, restart])

  const decide = (decision: Decision) => {
    if (game.status !== 'playing' || game.sending === 'yes') return
    setGame({ ...game, sending: 'yes' })
    const name = readSavedPlayerName()
    const move =
      decision.kind === 'say' && name ? { ...decision, name: name.slice(0, NAME_CHARS) } : decision
    play({ ...move, state: game.turn.state }).catch(() => setGame({ ...game, sending: 'failed' }))
  }

  const readTo = useCallback((beat: number) => {
    setGame((now) => (now.status === 'playing' ? { ...now, beat } : now))
  }, [])

  /** What the player does between two answers changes where they stand, but not the story. */
  const change = useCallback(
    (next: (state: SoloState) => SoloState) =>
      setGame((now) => {
        if (now.status !== 'playing') return now
        const state = next(now.turn.state)
        if (state === now.turn.state) return now
        const turn = opened({ ...now.turn, state })
        if (!isDraft && turn.next.kind !== 'ending') saveSoloTurn(id, turn)
        return { ...now, turn }
      }),
    [id, isDraft],
  )
  const find = (thing: string) =>
    change((state) =>
      state.clues.includes(thing) ? state : { ...state, clues: [...state.clues, thing] },
    )
  const note = (claim: SoloMemory) =>
    change(({ memory = [], ...state }) => ({
      ...state,
      memory: [...memory, claim].slice(-SOLO_MEMORY_LIMITS.entries),
    }))

  return { game, restart, decide, readTo, find, note }
}
