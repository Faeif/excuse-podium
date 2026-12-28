import type { SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { type ReactNode, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { play } from '../../sfx/sfx.ts'
import { useMoment } from '../../stage/effects/moments.ts'
import { ItemPicture } from '../../stage/ThingPicture.tsx'

type Answer = Extract<SoloTurnResponse['next'], { kind: 'answer' }>
type Deal = NonNullable<Answer['deals']>[number]

const Tile = ({ children }: { children: ReactNode }) => (
  <span className="flex size-12 shrink-0 items-center justify-center rounded-sm bg-linear-to-b from-cream to-cream-warm p-1 font-display text-label font-black">
    {children}
  </span>
)

/** What kind of deal it is, which decides how it is offered. */
const kindOf = ({ byTalk, wants, price, gives }: Deal) => {
  if (byTalk) return 'talk'
  if (price) return 'buy'
  if (wants) return gives ? 'swap' : 'give'
  return 'take'
}

/** What people here would hand over, and what they want for it. */
export function Deals({
  deals,
  isBusy,
  onDeal,
}: {
  deals: readonly Deal[]
  isBusy: boolean
  onDeal: (id: string) => void
}) {
  const { t } = useTranslation('solo')
  return (
    <ul aria-label={t('deal.title')} className="flex gap-2 overflow-x-auto p-0.5">
      {deals.map((deal) => {
        const { id, who, wants, gives, price, canPay } = deal
        const kind = kindOf(deal)
        const isAsk = kind === 'talk'
        const words = { name: who, wants: wants?.name, gives: gives?.name }
        return (
          <li key={id} className="shrink-0">
            <button
              type="button"
              disabled={isBusy || isAsk || !canPay}
              onClick={() => {
                play('tap')
                onDeal(id)
              }}
              className={`flex h-full max-w-80 cursor-pointer items-center gap-2 rounded-md border-2 p-1.5 pr-3 text-left focus-visible:outline-3 focus-visible:outline-cream disabled:cursor-default ${canPay && !isAsk ? 'border-marquee bg-ink-soft hover:border-cream' : 'border-dashed border-cream/25 bg-ink'}`}
            >
              {(wants || price) && (
                <Tile>
                  {wants ? (
                    <ItemPicture asset={wants.asset} />
                  ) : (
                    <span className="text-onair">−{price?.amount}</span>
                  )}
                </Tile>
              )}
              {(wants || price) && gives && (
                <span aria-hidden="true" className="font-display font-black text-marquee">
                  →
                </span>
              )}
              {gives && (
                <Tile>
                  <ItemPicture asset={gives.asset} />
                </Tile>
              )}
              <span className="min-w-0">
                <span className="block font-display text-label font-bold">
                  {keepThaiWords(t(`deal.${kind}`, words))}
                </span>
                <span className="block text-caption text-cream-dim">
                  {isAsk && t('deal.askFor', { name: who })}
                  {!isAsk && !canPay && t('deal.missing', { what: wants?.name ?? price?.label })}
                  {!isAsk && canPay && price && t('deal.costs', price)}
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** Shows what just changed hands. */
export function PassedToast({
  passed: { got, gave },
}: {
  passed: NonNullable<SoloTurnResponse['passed']>
}) {
  const { t } = useTranslation('solo')
  const perform = useMoment()
  const outcome = got ? 'got' : 'paid'
  useEffect(() => perform(outcome), [outcome, perform])
  const rows = [
    ...(gave ? [{ item: gave, text: t('deal.gave', { name: gave.name }), from: 0 }] : []),
    ...(got ? [{ item: got, text: t('deal.got', { name: got.name }), from: 1 }] : []),
  ]
  return (
    <div role="status" data-passed className="flex flex-wrap justify-center gap-3">
      {rows.map(({ item, text, from }) => (
        <motion.p
          key={item.id}
          initial={{ y: from ? -60 : 40, scale: 0.5, opacity: 0 }}
          animate={{ y: 0, scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18, delay: from * 0.35 }}
          className={`flex items-center gap-2 rounded-card border-3 border-ink py-1.5 pr-4 pl-2 font-display text-lead font-black ${from ? 'bg-saved text-ink' : 'bg-cream-dim text-ink'}`}
        >
          <motion.span
            initial={{ rotateY: from ? 540 : 0 }}
            animate={{ rotateY: 0 }}
            transition={{ duration: 0.9, delay: from * 0.35 }}
            className="shrink-0"
          >
            <ItemPicture asset={item.asset} className="h-12 w-14" />
          </motion.span>
          {keepThaiWords(text)}
        </motion.p>
      ))}
    </div>
  )
}
