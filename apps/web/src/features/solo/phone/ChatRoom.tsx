import {
  type HeldItem,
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
import { sendSoloChat } from '../soloApi.ts'
import { bagOf } from '../useSoloGame.ts'
import { addMessages, messagesLeft, readChats } from './chatStore.ts'
import { ChatView, PersonRow, TypingDots } from './PhoneApps.tsx'

type Person = SoloTurnResponse['cast'][number]
/** People need a moment to type, and longer for more. */
const typingMs = (text: string) => Math.min(1800, 450 + text.length * 28)
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

export function Contacts({
  storyId,
  turn: { cast, state },
  onOpen,
}: {
  storyId: string
  turn: SoloTurnResponse
  onOpen: (id: string) => void
}) {
  const { t } = useTranslation('solo')
  const [{ threads }] = useState(() => readChats(storyId))
  return (
    <ul>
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

/** Sends one message and lets the answer come in bubble by bubble. */
function useTexting(
  storyId: string,
  { state }: SoloTurnResponse,
  person: Person,
  onNoted: (claim: SoloMemory) => void,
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
    const next = addMessages(storyId, person.id, messages, state.nodeId)
    if (isHere.current) setChats(next)
  }
  const thread = chats.threads[person.id] ?? []
  const send = async (text: string, photo?: HeldItem) => {
    const name = readSavedPlayerName().slice(0, 20)
    setStatus('typing')
    try {
      const { bubbles, noted } = await sendSoloChat(storyId, {
        locale: normalizeLocale(i18n.language),
        state,
        to: person.id,
        text,
        thread: thread.slice(-SOLO_CHAT_LIMITS.thread),
        ...(name && { name }),
        ...(photo && { show: photo.id }),
      })
      // Only what arrived costs battery.
      add([{ mine: true, text, ...(photo && { photo: photo.name }) }])
      for (const bubble of bubbles) {
        if (isHere.current) await wait(typingMs(bubble))
        add([{ text: bubble }])
        if (isHere.current) play('tap')
      }
      if (noted) onNoted(noted)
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
  const { t } = useTranslation('solo')
  const { thread, status, send, left } = useTexting(storyId, turn, person, onNoted)
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState<string>()
  const [pending, setPending] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const evidence = bagOf(turn)
  const { name, portrait } = person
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
            portrait,
            messages: shown.map((message) => ({
              ...message,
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
