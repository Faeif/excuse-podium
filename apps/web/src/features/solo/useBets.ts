import type { SoloTurnResponse } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { readSavedPlayerName } from '../../lib/storyFormat.ts'
import { playSound } from '../../sfx/sfx.ts'
import { addMessages, GROUP, readChats } from './phone/chatStore.ts'
import { sendSoloGroup } from './soloApi.ts'

const MESSAGE_CHARS = 200
const THREAD = 12

export type Bets = NonNullable<SoloTurnResponse['state']['bets']>
export interface News {
  count: number
  latest: { name: string; portrait: string; text: string } | undefined
}
const NO_NEWS: News = { count: 0, latest: undefined }

/** Before every question the cast bets on the player, and settles what it had bet on the last answer. */
export function useBets(
  storyId: string,
  turn: SoloTurnResponse,
  members: readonly string[],
  onBets: (bets: Bets, members: string[]) => void,
) {
  const { i18n } = useTranslation()
  const [news, setNews] = useState<News>(NO_NEWS)
  const said = useRef<string>(undefined)
  const latest = useRef({ members, onBets, locale: normalizeLocale(i18n.language) })
  useEffect(() => {
    latest.current = { members, onBets, locale: normalizeLocale(i18n.language) }
  })
  const { next, state, verdict, without } = turn
  const isAsked = next.kind === 'answer' && next.say !== undefined && !state.talk

  // biome-ignore lint/correctness/useExhaustiveDependencies: once for every turn, with what is known then
  useEffect(() => {
    const { members, locale } = latest.current
    if (!isAsked || without?.includes('bets') || members.length < 2) return
    const excuse = verdict && said.current?.slice(0, MESSAGE_CHARS)
    const name = readSavedPlayerName().slice(0, 20)
    let isCurrent = true
    sendSoloGroup(storyId, {
      locale,
      state,
      members: [...members],
      thread: (readChats(storyId).threads[GROUP] ?? []).slice(-THREAD),
      ...(excuse && verdict && { settled: { excuse, worked: verdict.believed } }),
      ...(name && { name }),
    })
      .then(({ messages, bets = {} }) => {
        const last = messages.at(-1)
        const who = turn.cast.find(({ id }) => id === last?.who)
        if (!isCurrent || !last || !who) return
        addMessages(storyId, GROUP, messages, state.nodeId)
        latest.current.onBets(bets, [...members])
        playSound({ id: 'message', power: 'soft' })
        navigator.vibrate?.([40, 50, 40])
        setNews(({ count }) => ({
          count: count + messages.length,
          latest: { name: who.name, portrait: who.portrait, text: last.text },
        }))
      })
      // The bets are an extra: the story never waits for them.
      .catch(() => undefined)
    return () => {
      isCurrent = false
    }
  }, [turn.beats])

  return {
    news,
    tell: (text: string) => {
      said.current = text
    },
    read: () => setNews(NO_NEWS),
    hide: () => setNews((now) => ({ ...now, latest: undefined })),
  }
}
