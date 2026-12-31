import { LEGAL_CONFIG, SOURCE_CHANNELS, type SourceChannel } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '../../lib/auth-client.ts'

/** Optional post-onboarding 1-tap dark-social attribution strip (+5 coins once). */
export function SourceSurveyStrip() {
  const { t } = useTranslation()
  const { data: session } = useSession()
  const [visible, setVisible] = useState(false)
  const [doneMsg, setDoneMsg] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (!session?.user) return
    let active = true
    fetch('/api/onboarding/state', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { sourceRewardClaimed?: boolean; needsConsent?: boolean } | null) => {
        if (active && d && !d.sourceRewardClaimed && !d.needsConsent) setVisible(true)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [session?.user])

  if (!visible && !doneMsg) return null

  const submit = async (channel: SourceChannel) => {
    if (sending) return
    setSending(true)
    try {
      const res = await fetch('/api/onboarding/source', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel }),
      })
      if (res.ok) {
        const json = (await res.json()) as { coinsAwarded?: number }
        setVisible(false)
        setDoneMsg(
          t('growth.source.thanks', {
            coins: json.coinsAwarded ?? LEGAL_CONFIG.sourceSurveyBonusCoins,
          }),
        )
      }
    } finally {
      setSending(false)
    }
  }

  if (doneMsg) {
    return (
      <div className="rounded-card border border-saved/40 bg-saved/10 px-4 py-2.5 font-display text-caption font-bold text-saved">
        ✓ {doneMsg}
      </div>
    )
  }

  return (
    <section className="flex flex-col gap-2.5 rounded-card border border-marquee/30 bg-ink-soft/85 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-small font-black text-cream">{t('growth.source.title')}</p>
        <span className="rounded-pill bg-marquee/20 px-2.5 py-0.5 font-mono text-micro font-bold text-marquee">
          {t('growth.source.coinsShort', { coins: LEGAL_CONFIG.sourceSurveyBonusCoins })}
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {SOURCE_CHANNELS.map((ch) => (
          <button
            key={ch}
            type="button"
            disabled={sending}
            onClick={() => void submit(ch)}
            className="cursor-pointer rounded-pill border border-cream/20 bg-ink px-3 py-1.5 font-display text-caption font-bold text-cream-dim transition-colors hover:border-marquee hover:text-marquee disabled:opacity-50"
          >
            {t(`growth.source.channels.${ch}`)}
          </button>
        ))}
      </div>
    </section>
  )
}
