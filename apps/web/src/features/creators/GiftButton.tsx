import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { useSession } from '../../lib/auth-client.ts'
import { Button } from '../../ui/Button.tsx'
import { noteCoinsSpent } from '../../voice/useCoinWallet.ts'
import { SaveRejected } from '../create/savedEpisodes.ts'
import { loginPath } from '../entry/returnPath.ts'
import { giveGift } from './creatorsApi.ts'

type State = 'idle' | 'sure' | 'sending' | 'sent' | 'poor' | 'failed'

/** One present at one price. Coins leave only on the second tap. */
export function GiftButton({
  creator,
  name,
  price,
  here,
}: {
  creator: string
  name: string
  price: number
  here: string
}) {
  const { t } = useTranslation('create')
  const [state, setState] = useState<State>('idle')
  const [key, setKey] = useState(() => crypto.randomUUID())
  const { data: session } = useSession()
  const [, navigate] = useLocation()
  const send = async () => {
    setState('sending')
    try {
      await giveGift(creator, key)
      setKey(crypto.randomUUID())
      noteCoinsSpent()
      setState('sent')
    } catch (error) {
      setState(error instanceof SaveRejected && error.status === 409 ? 'poor' : 'failed')
    }
  }
  if (!session?.user) {
    return (
      <Button variant="secondary" onClick={() => navigate(loginPath(here))}>
        {t('gift.give', { price })}
      </Button>
    )
  }
  if (state === 'sure' || state === 'sending') {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <Button disabled={state === 'sending'} onClick={() => void send()}>
          {t(state === 'sending' ? 'gift.sending' : 'gift.sure', { name, price })}
        </Button>
        <Button variant="ghost" disabled={state === 'sending'} onClick={() => setState('idle')}>
          {t('gift.no')}
        </Button>
      </span>
    )
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" onClick={() => setState('sure')}>
        {t(state === 'sent' ? 'gift.again' : 'gift.give', { price })}
      </Button>
      {state !== 'idle' && (
        <span role="status" className="text-label font-bold text-marquee">
          {t(`gift.${state}`, { name })}{' '}
          {state === 'poor' && (
            <Link href="/settings?tab=plan" className="underline">
              {t('gift.coins')}
            </Link>
          )}
        </span>
      )}
    </span>
  )
}
