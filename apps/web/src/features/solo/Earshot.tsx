import type { SoloPact, SoloTurnResponse } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { motion } from 'motion/react'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { readSavedPlayerName } from '../../lib/storyFormat.ts'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { playSound } from '../../sfx/sfx.ts'
import { useMoment } from '../../stage/effects/moments.ts'
import { Button } from '../../ui/Button.tsx'
import { Input } from '../../ui/Field.tsx'
import { Modal } from '../../ui/Modal.tsx'
import { Face } from './phone/PhoneApps.tsx'
import { sendSoloAside } from './soloApi.ts'

type Person = SoloTurnResponse['cast'][number]
const WHISPER_CHARS = 200

export interface Whispering {
  storyId: string
  turn: SoloTurnResponse
  onPact: (pact: SoloPact) => void
  onVoice: (voice: string | undefined) => void
}

/** Who else will hear the answer, and what they bet on it. One of them can be asked to back the player up. */
export function Earshot({ near, whispering }: { near: readonly Person[]; whispering: Whispering }) {
  const { t } = useTranslation('solo')
  const { next, state, without } = whispering.turn
  const [person, setPerson] = useState<Person>()
  if (near.length === 0) return null
  const pact = state.pact?.at === state.nodeId ? state.pact : undefined
  const helper = near.find(({ id }) => id === pact?.who)
  const canWhisper =
    next.kind === 'answer' && next.say !== undefined && !pact && !without?.includes('witness')
  return (
    <div data-earshot className="flex flex-wrap items-center gap-1.5 text-caption text-cream">
      <span className="rounded-pill border-2 border-ink bg-ink px-2.5 py-0.5 font-display text-micro font-bold text-marquee shadow-note">
        {t('near.hears')}
      </span>
      {near.map((one, index) =>
        canWhisper ? (
          <motion.button
            key={one.id}
            initial={{ y: 14, scale: 0.6, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 16, delay: 0.25 + index * 0.1 }}
            type="button"
            aria-label={t('near.pull', { name: one.name })}
            onClick={() => {
              playSound({ id: 'plop' })
              setPerson(one)
            }}
            className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-pill border-2 border-dashed border-ink bg-cream-warm py-0.5 pr-2.5 pl-1 text-ink shadow-offset-marquee transition-[translate,background-color] duration-fast hover:-translate-y-0.5 hover:bg-marquee focus-visible:outline-3 focus-visible:outline-marquee"
          >
            <Face name={one.name} portrait={one.portrait} visual={one.visual} size="size-7" />
            <span className="max-w-36 truncate font-bold">{one.name}</span>
            <BetMark bet={state.bets?.[one.id]} />
          </motion.button>
        ) : (
          <span
            key={one.id}
            className="flex items-center gap-1.5 rounded-pill border-2 border-ink bg-cream py-0.5 pr-2.5 pl-1 text-ink shadow-note"
          >
            <Face name={one.name} portrait={one.portrait} visual={one.visual} size="size-6" />
            <span className="max-w-36 truncate font-bold">{one.name}</span>
            <BetMark bet={state.bets?.[one.id]} />
          </span>
        ),
      )}
      {canWhisper && <span className="text-cream-dim">{t('near.tap')}</span>}
      {helper && !pact?.done && (
        <motion.strong
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 380, damping: 14 }}
          className="text-marquee"
        >
          {t('near.arranged', { name: helper.name })}
        </motion.strong>
      )}
      {person && (
        <Whisper person={person} whispering={whispering} onClose={() => setPerson(undefined)} />
      )}
    </div>
  )
}

/** Says in one word on whose side they are. */
function BetMark({ bet }: { bet: boolean | undefined }) {
  const { t } = useTranslation('solo')
  if (bet === undefined) return null
  return (
    <motion.strong
      key={String(bet)}
      initial={{ rotateX: 90, scale: 1.6 }}
      animate={{ rotateX: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 14 }}
      className={`rounded-pill px-2 font-display text-caption ${bet ? 'bg-saved text-ink' : 'bg-onair text-cream'}`}
    >
      {t(bet ? 'bets.for' : 'bets.against')}
    </motion.strong>
  )
}

function Whisper({
  person: { id, name, portrait },
  whispering: { storyId, turn, onPact, onVoice },
  onClose,
}: {
  person: Person
  whispering: Whispering
  onClose: () => void
}) {
  const { t, i18n } = useTranslation('solo')
  const perform = useMoment()
  const [text, setText] = useState('')
  const [status, setStatus] = useState<'idle' | 'waiting' | 'ignored' | 'failed'>('idle')
  const [answer, setAnswer] = useState<{ say: string; pact: SoloPact }>()
  const close = () => {
    if (answer) {
      onPact(answer.pact)
      perform('arranged')
    }
    onClose()
  }
  const ask = async (event: FormEvent) => {
    event.preventDefault()
    const said = text.trim()
    if (!said || status === 'waiting') return
    setStatus('waiting')
    const called = readSavedPlayerName().slice(0, 20)
    try {
      const { say, pact, voice } = await sendSoloAside(storyId, {
        locale: normalizeLocale(i18n.language),
        state: turn.state,
        to: id,
        text: said,
        ...(called && { name: called }),
      })
      if (!say || !pact) return setStatus('ignored')
      setAnswer({ say, pact })
      onVoice(voice)
      setStatus('idle')
    } catch {
      setStatus('failed')
    }
  }
  return (
    <Modal open title={t('near.title', { name })} onClose={close}>
      <div className="flex flex-col items-center gap-4 text-center">
        <span
          className={
            status === 'waiting' ? 'motion-safe:animate-hover' : 'motion-safe:animate-peek'
          }
        >
          <Face name={name} portrait={portrait} size="size-28" />
        </span>
        {answer ? (
          <>
            <motion.blockquote
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 360, damping: 18 }}
              className="rounded-bubble bg-cream px-4 py-3 text-lead text-ink italic"
            >
              {keepThaiWords(answer.say)}
            </motion.blockquote>
            <p className="text-small text-cream-dim">{t('near.wonder', { name })}</p>
            <Button size="lg" onClick={close}>
              {t('near.back')}
            </Button>
          </>
        ) : (
          <form onSubmit={ask} className="flex w-full flex-col gap-3">
            <p className="text-body text-cream-dim">{t('near.explain', { name })}</p>
            <Input
              value={text}
              maxLength={WHISPER_CHARS}
              aria-label={t('near.write', { name })}
              placeholder={t('near.example')}
              onChange={({ target }) => setText(target.value)}
            />
            <p role="status" className="min-h-5 text-small text-cream">
              {status === 'waiting' && t('near.waiting', { name })}
              {status === 'ignored' && t('near.ignored', { name })}
              {status === 'failed' && t('phone.chatFailed')}
            </p>
            <Button type="submit" size="lg" disabled={!text.trim() || status === 'waiting'}>
              {t('near.whisper')}
            </Button>
          </form>
        )}
      </div>
    </Modal>
  )
}
