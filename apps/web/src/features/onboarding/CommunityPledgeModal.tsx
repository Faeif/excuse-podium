import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '../../lib/auth-client.ts'
import { Button } from '../../ui/index.ts'

const LOCAL_KEY = 'ep.pledge.accepted'

/** Two-promise Community Pledge shown once over dimmed Explore. */
export function CommunityPledgeModal() {
  const { t } = useTranslation()
  const { data: session } = useSession()
  const [open, setOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!session?.user) return
    try {
      if (window.localStorage.getItem(LOCAL_KEY) === '1') return
    } catch {
      return
    }
    let active = true
    fetch('/api/onboarding/state', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { pledgeAccepted?: boolean; needsConsent?: boolean } | null) => {
        if (!active || !data) return
        if (data.pledgeAccepted) {
          try {
            window.localStorage.setItem(LOCAL_KEY, '1')
          } catch {
            // ignore
          }
          return
        }
        if (!data.needsConsent) setOpen(true)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [session?.user])

  const accept = async () => {
    if (submitting) return
    setSubmitting(true)
    try {
      await fetch('/api/onboarding/pledge', { method: 'POST', credentials: 'include' })
      try {
        window.localStorage.setItem(LOCAL_KEY, '1')
      } catch {
        // ignore
      }
      setOpen(false)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/75 p-4 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            role="dialog"
            aria-modal="true"
            className="flex w-full max-w-md flex-col gap-5 rounded-card border border-cream/15 bg-ink-soft p-6 shadow-float"
          >
            <div className="text-center">
              <h2 className="font-display text-heading font-bold tracking-tight text-cream">
                {t('growth.pledge.title')}
              </h2>
              <p className="mt-1 text-small text-cream-dim">{t('growth.pledge.subtitle')}</p>
            </div>

            <div className="flex flex-col gap-3">
              <div className="rounded-md border border-cream/15 bg-ink p-4">
                <h3 className="font-display text-small font-black text-marquee">
                  {t('growth.pledge.p1Title')}
                </h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-caption text-cream-dim">
                  <li>{t('growth.pledge.p1a')}</li>
                  <li>{t('growth.pledge.p1b')}</li>
                </ul>
              </div>

              <div className="rounded-md border border-cream/15 bg-ink p-4">
                <h3 className="font-display text-small font-black text-saved">
                  {t('growth.pledge.p2Title')}
                </h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-caption text-cream-dim">
                  <li>{t('growth.pledge.p2a')}</li>
                  <li>{t('growth.pledge.p2b')}</li>
                </ul>
              </div>
            </div>

            <Button variant="clean" size="lg" disabled={submitting} onClick={() => void accept()}>
              {t('growth.pledge.agree')}
            </Button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
