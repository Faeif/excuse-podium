import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { normalizePromoCode } from '../lib/storyFormat.ts'
import { play } from '../sfx/sfx.ts'
import { Modal } from '../ui/Modal.tsx'
import type { PromoRedeemResult } from '../voice/useCoinWallet.ts'

export interface PromoCodeModalProps {
  open: boolean
  onRedeem: (code: string) => Promise<PromoRedeemResult>
  onClose: () => void
}

type FormState =
  { phase: 'idle' } | { phase: 'submitting' } | { phase: 'done'; result: PromoRedeemResult }

const ERROR_KEY = {
  invalid: 'promo.errorInvalid',
  already_redeemed: 'promo.errorAlreadyRedeemed',
  exhausted: 'promo.errorExhausted',
  unauthorized: 'promo.errorUnauthorized',
  rate_limited: 'promo.errorRateLimited',
  error: 'promo.errorNetwork',
} as const satisfies Record<Exclude<PromoRedeemResult['status'], 'redeemed'>, string>

export function PromoCodeModal({ open, onRedeem, onClose }: PromoCodeModalProps) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [code, setCode] = useState('')
  const [state, setState] = useState<FormState>({ phase: 'idle' })

  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    setCode('')
    setState({ phase: 'idle' })
    inputRef.current?.focus()
    return () => previouslyFocused?.focus()
  }, [open])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (state.phase === 'submitting') return
    play('tap')
    setState({ phase: 'submitting' })
    const result = await onRedeem(code)
    setState({ phase: 'done', result })
    if (result.status === 'redeemed') play('sting')
  }

  const result = state.phase === 'done' ? state.result : null
  const isSubmitting = state.phase === 'submitting'

  return (
    <Modal open={open} title={t('promo.title')} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
        <label htmlFor="promo-code-input" className="text-small text-cream-dim">
          {t('promo.hint')}
        </label>
        <input
          ref={inputRef}
          id="promo-code-input"
          value={code}
          onChange={(e) => setCode(normalizePromoCode(e.target.value))}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={24}
          placeholder={t('promo.placeholder')}
          aria-invalid={result !== null && result.status !== 'redeemed'}
          aria-describedby="promo-code-status"
          className="min-h-11 rounded-md border-2 border-ink bg-ink px-3 py-2 font-display text-lead font-black uppercase tracking-widest text-marquee placeholder:text-cream-dim focus-visible:outline-2 focus-visible:outline-marquee"
        />
        <div id="promo-code-status" aria-live="polite">
          {result?.status === 'redeemed' && (
            <p className="rounded-md border-2 border-ink bg-saved px-3 py-2 font-display text-label font-extrabold text-ink">
              {t('promo.success', { coins: result.coinsAwarded })}
            </p>
          )}
          {result && result.status !== 'redeemed' && (
            <p
              role="alert"
              className="rounded-md border-2 border-onair bg-ink px-3 py-2 text-small text-onair"
            >
              {t(ERROR_KEY[result.status])}
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={code.length < 2 || isSubmitting}
          aria-busy={isSubmitting}
          className="min-h-11 rounded-pill border-2 border-ink bg-marquee px-4 py-2 font-display text-label font-extrabold text-ink shadow-offset-onair transition-transform duration-fast ease-pop active:translate-x-press active:translate-y-press active:shadow-none disabled:opacity-50 disabled:shadow-none motion-reduce:transition-none"
        >
          {isSubmitting ? t('promo.submitting') : t('promo.submit')}
        </button>
      </form>
    </Modal>
  )
}
