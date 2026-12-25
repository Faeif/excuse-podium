import type { StoryPhone } from '@ep/contracts'
import { useAnimate, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../../lib/thaiWrap.ts'
import { play } from '../../../sfx/sfx.ts'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'] as const
const CODE_LENGTH = 4

/** Four digits between the player and what they should not be reading. */
export function PhoneLock({
  lock: { code, hint },
  time,
  onOpen,
}: {
  lock: NonNullable<StoryPhone['lock']>
  /** Without a clock it is only a lock, on a safe or a suitcase. */
  time?: string
  onOpen: () => void
}) {
  const { t } = useTranslation('solo')
  const [typed, setTyped] = useState('')
  const [isWrong, setWrong] = useState(false)
  const [dots, animate] = useAnimate()
  const isCalm = useReducedMotion()

  const press = (key: string) => {
    if (key === '⌫') return setTyped(typed.slice(0, -1))
    const next = typed + key
    play('tap')
    setWrong(false)
    if (next.length < CODE_LENGTH) return setTyped(next)
    setTyped('')
    if (next === code) {
      play('sting')
      return onOpen()
    }
    setWrong(true)
    play('boom')
    if (!isCalm) animate(dots.current, { x: [0, -12, 12, -8, 8, 0] }, { duration: 0.4 })
  }
  return (
    <div className="flex flex-1 flex-col items-center px-5 pt-2">
      {time && (
        <p
          aria-hidden="true"
          className="text-clock leading-none font-black text-cream/90 tabular-nums"
        >
          {time}
        </p>
      )}
      <p role="status" className="mt-3 text-small font-bold">
        {t(isWrong ? 'phone.wrongCode' : 'phone.enterCode')}
      </p>
      <div
        ref={dots}
        role="img"
        aria-label={t('phone.typed', { count: typed.length })}
        className="my-3 flex gap-3"
      >
        {Array.from({ length: CODE_LENGTH }, (_, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: four dots that never move
            key={i}
            className={`size-3.5 rounded-pill border-2 border-cream ${i < typed.length ? 'bg-cream' : ''}`}
          />
        ))}
      </div>
      {hint && <p className="text-center text-caption text-cream-dim">{keepThaiWords(hint)}</p>}
      <div className="mt-auto grid w-full max-w-60 grid-cols-3 gap-x-5 gap-y-2.5 pb-4">
        {KEYS.map((key) =>
          key ? (
            <button
              key={key}
              type="button"
              aria-label={key === '⌫' ? t('phone.erase') : key}
              onClick={() => press(key)}
              className="flex aspect-square cursor-pointer items-center justify-center rounded-pill bg-cream/20 font-display text-title font-bold backdrop-blur-md hover:bg-cream/30 focus-visible:outline-3 focus-visible:outline-cream active:bg-cream/60"
            >
              {key}
            </button>
          ) : (
            <span key="gap" />
          ),
        )}
      </div>
    </div>
  )
}
