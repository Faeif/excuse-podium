import { type AskedBefore, OLD_LIE_LIMITS, type SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { type FormEvent, type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { play } from '../../sfx/sfx.ts'
import { Button } from '../../ui/Button.tsx'
import { Input } from '../../ui/Field.tsx'
import { StageFrame } from '../../ui/index.ts'
import { ChatView, Face } from './phone/PhoneApps.tsx'

const LATE = '23:47'

/** Somebody already asked the player for an excuse yesterday. What they answer comes back in the story. */
export function Yesterday({
  turn: { title, cast },
  asked: { who, ask, ideas, by },
  onAnswer,
}: {
  turn: SoloTurnResponse
  asked: AskedBefore
  onAnswer: (said: string) => void
}) {
  const { t } = useTranslation('solo')
  const [text, setText] = useState('')
  const [said, setSaid] = useState<string>()
  const { name = '', portrait } = cast.find(({ id }) => id === who) ?? {}
  const Paper = by === 'letter' ? Letter : Message
  const send = (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim()) return
    play('whoosh')
    setSaid(text.trim())
  }
  return (
    <StageFrame>
      <section
        aria-labelledby="yesterday"
        className="mx-auto flex w-full max-w-lg flex-col items-center gap-4 py-6"
      >
        <header className="text-center">
          <p className="font-display text-label font-bold text-cream-dim">{title}</p>
          <h1 id="yesterday" className="font-display text-title font-black text-cream">
            {keepThaiWords(t('yesterday.title', { name }))}
          </h1>
        </header>
        <Paper name={name} portrait={portrait} ask={ask} said={said} />
        {said ? (
          <div role="status" className="flex flex-col items-center gap-3 text-center">
            <p className="text-body text-cream-dim">{t('yesterday.seen', { name })}</p>
            <p className="font-display text-lead font-bold text-marquee">{t('yesterday.warn')}</p>
            <Button size="lg" onClick={() => onAnswer(said)}>
              {t('yesterday.begin')}
            </Button>
          </div>
        ) : (
          <form onSubmit={send} className="flex w-full flex-col gap-3">
            <Input
              value={text}
              maxLength={OLD_LIE_LIMITS.said}
              aria-label={t('yesterday.write')}
              placeholder={t('yesterday.write')}
              enterKeyHint="send"
              onChange={({ target }) => setText(target.value)}
            />
            <p className="text-small text-cream-dim">{t('yesterday.ideas')}</p>
            <ul className="flex flex-wrap gap-2">
              {ideas.filter(Boolean).map((idea) => (
                <li key={idea}>
                  <button
                    type="button"
                    onClick={() => {
                      play('tap')
                      setText(idea)
                    }}
                    className="min-h-11 cursor-pointer rounded-pill border-2 border-cream/30 bg-ink px-4 text-left text-label hover:border-marquee focus-visible:outline-3 focus-visible:outline-cream"
                  >
                    {keepThaiWords(idea)}
                  </button>
                </li>
              ))}
            </ul>
            <Button type="submit" size="lg" disabled={!text.trim()}>
              {t('yesterday.send')}
            </Button>
          </form>
        )}
      </section>
    </StageFrame>
  )
}

interface PaperProps {
  name: string
  portrait: string | undefined
  ask: string
  said: string | undefined
}

/** Buzzes in like a message late at night. */
function Message({ name, portrait, ask, said }: PaperProps) {
  const { t } = useTranslation('solo')
  return (
    <motion.div
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, rotate: [3, -3, 2, 0], opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="w-full overflow-hidden rounded-card border border-cream/20 bg-ink shadow-float"
    >
      <p className="flex items-center gap-3 border-b border-cream/10 p-3">
        <Face name={name} portrait={portrait} size="size-12" />
        <span className="font-display text-lead font-bold">{name}</span>
      </p>
      <ChatView
        chat={{
          with: name,
          messages: [
            { text: ask, at: `${t('yesterday.when')} ${LATE}` },
            ...(said ? [{ mine: true as const, text: said }] : []),
          ],
        }}
      />
    </motion.div>
  )
}

const Ink = ({ children }: { children: ReactNode }) => (
  <p className="font-display text-lead leading-relaxed italic">{children}</p>
)

/** For worlds without phones. */
function Letter({ name, portrait, ask, said }: PaperProps) {
  const { t } = useTranslation('solo')
  return (
    <motion.div
      initial={{ y: 60, rotate: 6, opacity: 0 }}
      animate={{ y: 0, rotate: -1.5, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 160, damping: 16 }}
      className="flex w-full flex-col gap-4 rounded-md border-2 border-ink bg-cream-warm p-6 text-ink shadow-stage"
    >
      <Ink>{keepThaiWords(ask)}</Ink>
      <p className="flex items-center justify-end gap-2 font-display text-label font-bold">
        {t('yesterday.letter', { name })}
        <Face name={name} portrait={portrait} size="size-11" />
      </p>
      {said && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="border-t-2 border-dashed border-ink/40 pt-3"
        >
          <Ink>“{keepThaiWords(said)}”</Ink>
        </motion.div>
      )}
    </motion.div>
  )
}
