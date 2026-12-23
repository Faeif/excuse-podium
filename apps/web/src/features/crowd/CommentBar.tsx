import { CommentResponse } from '@ep/contracts'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Input } from '../../ui/Field.tsx'

const QUICK = ['cap', 'laugh', 'saved', 'again'] as const

type Turn = { status: 'ready' } | { status: 'sending' } | { status: 'waiting'; seconds: number }
type Note = 'shown' | 'blocked' | 'failed'

interface CommentBarProps {
  roomCode: string
  playerToken: string
  maxChars: number
  cooldownSeconds: number
}

/** Puts a line on the big screen: one tap for the usual shouts, or type your own. */
export function CommentBar({ roomCode, playerToken, maxChars, cooldownSeconds }: CommentBarProps) {
  const { t } = useTranslation('phone')
  const [text, setText] = useState('')
  const [turn, setTurn] = useState<Turn>({ status: 'ready' })
  const [note, setNote] = useState<Note | null>(null)

  useEffect(() => {
    if (turn.status !== 'waiting') return
    const timer = setTimeout(() => {
      setTurn({ status: 'ready' })
      setNote(null)
    }, turn.seconds * 1000)
    return () => clearTimeout(timer)
  }, [turn])

  const post = async (line: string): Promise<boolean> => {
    setTurn({ status: 'sending' })
    setNote(null)
    try {
      const response = await fetch(`/api/rooms/${roomCode}/comments`, {
        method: 'POST',
        headers: { authorization: `Bearer ${playerToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({ text: line }),
        signal: AbortSignal.timeout(5000),
      })
      if (response.ok) {
        const { cooldownSeconds: seconds } = CommentResponse.parse(await response.json())
        setTurn({ status: 'waiting', seconds })
        setNote('shown')
        return true
      }
      setTurn(
        response.status === 429
          ? { status: 'waiting', seconds: cooldownSeconds }
          : { status: 'ready' },
      )
      setNote(response.status === 422 ? 'blocked' : 'failed')
    } catch {
      setTurn({ status: 'ready' })
      setNote('failed')
    }
    return false
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (await post(text.trim())) setText('')
  }

  const mustWait = turn.status !== 'ready'
  return (
    <section
      aria-label={t('comment.title')}
      className="sticky bottom-2 z-20 flex flex-col gap-2 rounded-card border-2 border-cream/20 bg-ink-soft p-2.5"
    >
      <div className="grid grid-cols-4 gap-1.5">
        {QUICK.map((shout) => (
          <button
            key={shout}
            type="button"
            disabled={mustWait}
            onClick={() => void post(t(`comment.quick.${shout}`))}
            className="min-h-11 cursor-pointer rounded-pill border-2 border-cream/20 bg-ink px-1 font-display text-caption font-bold text-cream transition-transform duration-fast focus-visible:outline-3 focus-visible:outline-marquee active:scale-95 disabled:opacity-40 motion-reduce:transition-none"
          >
            {t(`comment.quick.${shout}`)}
          </button>
        ))}
      </div>
      <form className="flex gap-2" onSubmit={(event) => void submit(event)}>
        <Input
          aria-label={t('comment.title')}
          placeholder={t('comment.placeholder')}
          value={text}
          maxLength={maxChars}
          autoComplete="off"
          enterKeyHint="send"
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" size="sm" disabled={mustWait || !text.trim()} className="shrink-0">
          {t(turn.status === 'waiting' ? 'comment.wait' : 'comment.send')}
        </Button>
      </form>
      <p role="status" className="text-caption text-cream-dim empty:hidden">
        {note && t(`comment.${note}`)}
      </p>
    </section>
  )
}
