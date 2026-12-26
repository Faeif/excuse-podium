import {
  type HeldItem,
  type Locale,
  SOLO_CHAT_LIMITS,
  type SoloMemory,
  type SoloTurnResponse,
} from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { readSavedPlayerName } from '../../../lib/storyFormat.ts'
import { play } from '../../../sfx/sfx.ts'
import { Input } from '../../../ui/Field.tsx'
import { EvidenceRow } from '../EvidenceRow.tsx'
import { sendSoloChat, sendSoloGroup } from '../soloApi.ts'
import type { Bets } from '../useBets.ts'
import { bagOf } from '../useSoloGame.ts'
import { addMessages, GROUP, messagesLeft, readChats } from './chatStore.ts'
import { ChatView, Face, PersonRow, TypingDots } from './PhoneApps.tsx'

type Person = SoloTurnResponse['cast'][number]
/** People need a moment to type, and longer for more. */
const typingMs = (text: string) => Math.min(1800, 450 + text.length * 28)
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

export function Contacts({
  storyId,
  turn: { cast, state },
  hasGroup,
  onOpen,
}: {
  storyId: string
  turn: SoloTurnResponse
  hasGroup: boolean
  onOpen: (id: string) => void
}) {
  const { t } = useTranslation('solo')
  const [{ threads }] = useState(() => readChats(storyId))
  return (
    <ul>
      {hasGroup && (
        <PersonRow
          name={t('phone.group')}
          text={threads[GROUP]?.at(-1)?.text ?? t('phone.groupQuiet')}
          onOpen={() => onOpen(GROUP)}
        />
      )}
      {cast.map(({ id, name, portrait }) => {
        const count = (state.memory ?? []).filter(({ to }) => to === id).length
        return (
          <PersonRow
            key={id}
            name={name}
            portrait={portrait}
            text={threads[id]?.at(-1)?.text ?? t('phone.sayHi')}
            at={count > 0 ? t('memory.knows', { count }) : undefined}
            onOpen={() => onOpen(id)}
          />
        )
      })}
    </ul>
  )
}

type Message = Parameters<typeof addMessages>[2][number]
type Bubble = Pick<Message, 'who' | 'text'>

/** Sends one message and lets the answers come in bubble by bubble. */
function useTexting(
  storyId: string,
  { state }: SoloTurnResponse,
  to: string,
  ask: (
    text: string,
    known: { locale: Locale; thread: Message[]; name?: string },
    photo?: HeldItem,
  ) => Promise<Bubble[]>,
) {
  const { i18n } = useTranslation()
  const [chats, setChats] = useState(() => readChats(storyId))
  const [status, setStatus] = useState<'idle' | 'typing' | 'read' | 'failed'>('idle')
  const isHere = useRef(true)
  useEffect(() => {
    isHere.current = true
    return () => {
      isHere.current = false
    }
  }, [])
  const add = (messages: Parameters<typeof addMessages>[2]) => {
    const next = addMessages(storyId, to, messages, state.nodeId)
    if (isHere.current) setChats(next)
  }
  const thread = chats.threads[to] ?? []
  const send = async (text: string, photo?: HeldItem) => {
    const name = readSavedPlayerName().slice(0, 20)
    setStatus('typing')
    try {
      const known = {
        locale: normalizeLocale(i18n.language),
        thread: thread.slice(-SOLO_CHAT_LIMITS.thread),
        ...(name && { name }),
      }
      const bubbles = await ask(text, known, photo)
      // Only what arrived costs battery.
      add([{ mine: true, text, ...(photo && { photo: photo.name }) }])
      for (const bubble of bubbles) {
        if (isHere.current) await wait(typingMs(bubble.text))
        add([bubble])
        if (isHere.current) play('tap')
      }
      setStatus(bubbles.length > 0 ? 'idle' : 'read')
      return true
    } catch {
      setStatus('failed')
      return false
    }
  }
  return { thread, status, send, left: messagesLeft(chats, state.nodeId) }
}

export function ChatRoom({
  storyId,
  turn,
  person,
  onNoted,
}: {
  storyId: string
  turn: SoloTurnResponse
  person: Person
  onNoted: (claim: SoloMemory) => void
}) {
  const { state } = turn
  const texting = useTexting(storyId, turn, person.id, async (text, known, photo) => {
    const { bubbles, noted } = await sendSoloChat(storyId, {
      ...known,
      state,
      to: person.id,
      text,
      ...(photo && { show: photo.id }),
    })
    if (noted) onNoted(noted)
    return bubbles.map((bubble) => ({ text: bubble }))
  })
  return <Conversation turn={turn} name={person.name} texting={texting} evidence={bagOf(turn)} />
}

/** Everybody the player has met writes here, mostly about the player. */
export function GroupRoom({
  storyId,
  turn,
  onBets,
}: {
  storyId: string
  turn: SoloTurnResponse
  onBets: (bets: Bets, members: string[]) => void
}) {
  const { t } = useTranslation('solo')
  const texting = useTexting(storyId, turn, GROUP, async (text, known) => {
    const members = turn.cast.map(({ id }) => id)
    const { messages, bets } = await sendSoloGroup(storyId, {
      ...known,
      state: turn.state,
      members,
      text,
    })
    if (bets) onBets(bets, members)
    return messages
  })
  return (
    <>
      <Odds turn={turn} />
      <Conversation turn={turn} name={t('phone.group')} texting={texting} evidence={[]} />
    </>
  )
}

/** Who has their bet on the player, and who against. */
function Odds({ turn: { cast, state } }: { turn: SoloTurnResponse }) {
  const { t } = useTranslation('solo')
  const { bets = {} } = state
  const side = (isFor: boolean) => cast.filter(({ id }) => bets[id] === isFor)
  if (side(true).length + side(false).length === 0) return null
  return (
    <dl className="grid shrink-0 grid-cols-2 border-b border-cream/10 text-center">
      {[true, false].map((isFor) => (
        <div key={String(isFor)} className={`p-2 ${isFor ? 'bg-saved/15' : 'bg-onair/15'}`}>
          <dt
            className={`font-display text-caption font-bold ${isFor ? 'text-saved' : 'text-onair'}`}
          >
            {t(isFor ? 'bets.survives' : 'bets.falls')}
          </dt>
          <dd className="mt-1 flex min-h-8 justify-center -space-x-1.5">
            {side(isFor).map(({ id, name, portrait }) => (
              <span key={id} title={name}>
                <Face name={name} portrait={portrait} size="size-8" />
                <span className="sr-only">{name}</span>
              </span>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function Conversation({
  turn: { cast },
  name,
  texting: { thread, status, send, left },
  evidence,
}: {
  turn: SoloTurnResponse
  name: string
  texting: ReturnType<typeof useTexting>
  evidence: readonly HeldItem[]
}) {
  const { t } = useTranslation('solo')
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState<string>()
  const [pending, setPending] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const isBusy = status === 'typing'
  // biome-ignore lint/correctness/useExhaustiveDependencies: follows whatever comes in
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [thread.length, status])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const said = text.trim()
    if (!said || isBusy || left === 0) return
    play('whoosh')
    setPending(said)
    setText('')
    const isSent = await send(
      said,
      evidence.find(({ id }) => id === photo),
    )
    setPending('')
    if (isSent) setPhoto(undefined)
    else setText(said)
  }
  const isPendingShown = pending !== '' && thread.findLast(({ mine }) => mine)?.text !== pending
  const shown = isPendingShown ? [...thread, { mine: true as const, text: pending }] : thread
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <ChatView
          chat={{
            with: name,
            messages: shown.map((message) => ({
              ...message,
              from: cast.find(({ id }) => id === message.who),
              asset: evidence.find((item) => item.name === message.photo)?.asset,
            })),
          }}
        />
        {isBusy && <TypingDots />}
        <p role="status" className="min-h-6 px-3 pb-2 text-caption text-cream-dim">
          {isBusy && <span className="sr-only">{t('phone.typing', { name })}</span>}
          {status === 'read' && t('phone.read')}
          {status === 'failed' && <span className="text-onair">{t('phone.chatFailed')}</span>}
        </p>
        <div ref={end} />
      </div>
      <form
        onSubmit={submit}
        className="flex shrink-0 flex-col gap-1.5 border-t border-cream/10 px-3 pt-2"
      >
        {evidence.length > 0 && left > 0 && (
          <EvidenceRow
            label={t('phone.attach')}
            things={evidence}
            shown={photo}
            onShow={setPhoto}
          />
        )}
        <div className="flex gap-1.5">
          <Input
            value={text}
            maxLength={SOLO_CHAT_LIMITS.text}
            disabled={left === 0}
            aria-label={t('phone.write', { name })}
            placeholder={t('phone.write', { name })}
            enterKeyHint="send"
            onChange={({ target }) => setText(target.value)}
          />
          <button
            type="submit"
            aria-label={t('phone.sendText')}
            disabled={isBusy || left === 0 || !text.trim()}
            className="flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-pill bg-logic font-display text-title font-black text-paper focus-visible:outline-3 focus-visible:outline-cream disabled:cursor-default disabled:opacity-40"
          >
            ↑
          </button>
        </div>
        <p className="text-center text-caption text-cream-dim">
          {t(left > 0 ? 'phone.left' : 'phone.empty', { count: left })}
        </p>
      </form>
    </>
  )
}
