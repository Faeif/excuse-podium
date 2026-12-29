import {
  type HeldItem,
  held,
  isInBag,
  SOLO_MEMORY_LIMITS,
  type SoloBeat,
  type SoloMemory,
  type SoloPact,
  type SoloState,
  type SoloTurnResponse,
} from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { readSavedPlayerName } from '../../lib/storyFormat.ts'
import { posed } from '../../stage/posed.ts'
import { entersWith, type OnStage, standing } from '../../stage/standing.ts'
import { addMessages, forgetChats } from './phone/chatStore.ts'
import { plain } from './SearchPlace.tsx'
import { rememberSaid, saidElsewhere } from './saidBefore.ts'
import { sharedLine } from './shareCard.ts'
import { type SoloMove, sendSoloMove } from './soloApi.ts'
import { dropSoloTurn, readSoloSave, saveSoloTurn } from './soloSave.ts'

const NAME_CHARS = SOLO_MEMORY_LIMITS.name

/** A line that has been on stage; no name means the narrator. */
export interface PastLine {
  isYou: boolean
  name: string | undefined
  say: string
  place: string
  /** Who says it, and what it does to who is on stage. */
  who?: SoloBeat['who']
  stage?: SoloBeat['stage']
  pose?: SoloBeat['pose']
}

export type SoloGame =
  | { status: 'loading' | 'missing' | 'failed' | 'adults' | 'signedOut' | 'locked' }
  | {
      status: 'playing'
      turn: SoloTurnResponse
      beat: number
      /** What was said in the turns before this one. */
      past: PastLine[]
      /** Everybody met before those lines, when the story is picked up again later. */
      met: readonly string[]
      sending: 'no' | 'yes' | 'failed'
      newEnding: boolean
    }

type Decision =
  | { kind: 'choice'; option: number }
  | { kind: 'say'; text: string; show?: string | undefined; near: string[] }
  | { kind: 'deal'; deal: string }
  | { kind: 'walk'; to: string }
  | { kind: 'door'; thing: string }
  | { kind: 'use-item'; item: string }
  | { kind: 'input'; text: string; triesUsed?: number | undefined }
  | { kind: 'slider'; value: number }
  | { kind: 'evidence'; item: string }
  | { kind: 'minigame'; outcome: 'great' | 'win' | 'lose'; score?: number | undefined }

/** The player knows what they just said, so the story picks up at the reaction to it. */
const firstBeat = ({ beats }: SoloTurnResponse) => (beats[0]?.who === 'you' ? 1 : 0)

const toPast = (
  { who, say, place, stage, pose }: SoloBeat,
  { cast }: SoloTurnResponse,
): PastLine => ({
  isYou: who === 'you',
  name: cast.find(({ id }) => id === who)?.name,
  say,
  place: `${place.backdrop} ${place.name}`,
  ...(who && { who }),
  ...(stage && { stage }),
  ...(pose && { pose }),
})

/** Who has come on since the story reached the place it is in. Nobody stands around before their entrance. */
export function onStage(lines: readonly PastLine[]): OnStage[] {
  const here = lines.at(-1)?.place
  const cameFrom = lines.findLastIndex(({ place }) => place !== here)
  return standing(lines.slice(cameFrom + 1))
}

/** One line of what was said, ready to be made into a picture. */
export const shareable = ({ title, cast }: SoloTurnResponse, lines: PastLine[], index: number) =>
  sharedLine(
    lines.map(({ who, pose = 'neutral', place, ...line }) => {
      const portrait = cast.find(({ id }) => id === who)?.portrait
      return {
        ...line,
        backdrop: place.split(' ')[0] ?? '',
        portrait: portrait && posed(portrait, pose),
      }
    }),
    index,
    title,
  )

/** The last time the player spoke and somebody answered: what they will want to show around. */
export function bestExchange({ turn, past }: Extract<SoloGame, { status: 'playing' }>) {
  const lines = linesSoFar(turn, turn.beats.length - 1, past)
  const at = lines.findLastIndex(({ name }, index) => name && lines[index - 1]?.isYou)
  return at < 0 ? null : shareable(turn, lines, at)
}

/** Who can hear the player when they answer. */
export const nearNow = ({ turn, past }: Extract<SoloGame, { status: 'playing' }>) =>
  onStage(linesSoFar(turn, turn.beats.length - 1, past)).map(({ id }) => id)

/** Everybody the player has met so far: the only people they could text. */
export const metSoFar = ({ turn, beat, past, met }: Extract<SoloGame, { status: 'playing' }>) =>
  new Set([...met, ...linesSoFar(turn, beat, past).flatMap(entersWith)])

/** Everything the player found or was given and still has, in the order they got it. */
export function bagOf({ found = [], items = [], beats, state }: SoloTurnResponse): HeldItem[] {
  const here = beats.flatMap(({ place }) => place.things ?? [])
  const lying = [...found, ...here].map((thing) => held(plain(thing)))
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
  const { turn, met = [] } = readSoloSave(id)
  if (!turn) return { status: 'loading' }
  const beat = turn.beats.length - 1
  return { status: 'playing', turn, beat, past: [], met, sending: 'no', newEnding: false }
}

/** A draft keeps changing, so it always starts over and leaves nothing on the device. */
export function useSoloGame(id: string, isDraft = false, after?: string) {
  const { i18n } = useTranslation()
  const locale = normalizeLocale(i18n.language)
  const [game, setGame] = useState<SoloGame>(() => (isDraft ? { status: 'loading' } : resumed(id)))

  const play = useCallback(
    async (move: SoloMove) => {
      const sent = await sendSoloMove(id, { locale, move })
      // The story was rewritten since they stopped, so where they stood is gone.
      // What they reached stays on the device, and goes on once they are back.
      if (sent === 'signedOut') return setGame({ status: 'signedOut' })
      const turn =
        sent === 'changed' ? await sendSoloMove(id, { locale, move: { kind: 'start' } }) : sent
      if (!turn && !isDraft) dropSoloTurn(id)
      if (!turn || turn === 'changed' || turn === 'signedOut') return setGame({ status: 'missing' })
      if (turn === 'locked') return setGame({ status: 'locked' })
      if (turn === 'adults') return setGame({ status: 'adults' })
      if (move.kind === 'start' && !isDraft) dropSoloTurn(id)
      const newEnding = !isDraft && saveSoloTurn(id, turn)
      setGame((before) => ({
        status: 'playing',
        turn,
        beat: firstBeat(turn),
        past:
          move.kind !== 'start' && before.status === 'playing'
            ? linesSoFar(before.turn, before.turn.beats.length, before.past)
            : [],
        met: move.kind !== 'start' && before.status === 'playing' ? before.met : [],
        sending: 'no',
        newEnding,
      }))
    },
    [id, locale, isDraft],
  )

  const restart = useCallback(() => {
    setGame({ status: 'loading' })
    forgetChats(id)
    const start = isDraft
      ? { draft: true as const, ...(after && { after }) }
      : { past: saidElsewhere(id) }
    play({ kind: 'start', ...start }).catch(() => setGame({ status: 'failed' }))
  }, [id, play, isDraft, after])

  useEffect(() => {
    if (isDraft || !readSoloSave(id).turn) restart()
  }, [id, isDraft, restart])

  const decide = (decision: Decision) => {
    if (game.status !== 'playing' || game.sending === 'yes') return
    setGame({ ...game, sending: 'yes' })
    const name = readSavedPlayerName()
    if (decision.kind === 'say' && !isDraft) rememberSaid(id, decision.text)
    const move =
      decision.kind === 'say' && name ? { ...decision, name: name.slice(0, NAME_CHARS) } : decision
    play({ ...move, state: game.turn.state }).catch(() => setGame({ ...game, sending: 'failed' }))
  }

  /** The story begins once the player has answered for yesterday. */
  const answerBefore = (said: string) => {
    if (game.status !== 'playing' || !game.turn.asked) return
    const { asked, ...turn } = game.turn
    const { who, ask } = asked
    if (asked.by === 'phone')
      addMessages(id, who, [{ text: ask }, { mine: true, text: said }], 'before')
    const begun = { ...turn, state: { ...turn.state, before: { who, ask, said } } }
    if (!isDraft) saveSoloTurn(id, begun)
    setGame({ ...game, turn: begun })
  }

  /** They have been reminded of what happened. */
  const beginPart = () => {
    if (game.status !== 'playing') return
    const { recap: _, ...turn } = game.turn
    if (!isDraft) saveSoloTurn(id, turn)
    setGame({ ...game, turn })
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
    change((state) => {
      const { memory = [] } = state
      if (memory.some(({ to, fact }) => to === claim.to && fact === claim.fact)) return state
      return { ...state, memory: [...memory, claim].slice(-SOLO_MEMORY_LIMITS.entries) }
    })

  const arrange = (pact: SoloPact) => change((state) => ({ ...state, pact }))
  /** While they bet the group talks, so now everybody knows what was said out loud. */
  const placeBets = (bets: NonNullable<SoloState['bets']>, members: string[]) =>
    change(({ memory, ...state }) => ({
      ...state,
      bets,
      ...(memory && {
        memory: memory.map((claim) => (claim.quiet ? claim : { ...claim, heard: members })),
      }),
    }))

  return { game, restart, answerBefore, beginPart, decide, readTo, find, note, arrange, placeBets }
}
