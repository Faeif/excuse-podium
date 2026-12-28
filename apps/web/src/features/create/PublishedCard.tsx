import { motion, useReducedMotion } from 'motion/react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Sticker } from '../../ui/Sticker.tsx'

const COPIED_MS = 1800

/** The moment an episode goes live: everything needed to get friends into it. */
export function PublishedCard({ sharePath }: { sharePath: string }) {
  const { t } = useTranslation('create')
  const reducedMotion = useReducedMotion()
  const url = `${window.location.origin}${sharePath}`
  const [qr, setQr] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let active = true
    QRCode.toDataURL(url, { margin: 1, width: 320 }).then(
      (image) => active && setQr(image),
      () => active && setQr(null),
    )
    return () => {
      active = false
    }
  }, [url])

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copied])

  return (
    <motion.section
      initial={reducedMotion ? false : { scale: 0.92, rotate: -2 }}
      animate={{ scale: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 240, damping: 18 }}
      className="flex flex-col gap-4 rounded-lg border-3 border-ink bg-marquee p-5 text-ink shadow-offset-onair sm:p-6"
    >
      <h3 className="flex items-center gap-3 font-display text-display font-black italic">
        <Sticker id="sticker.party" size="lg" />
        {t('published.heading')}
      </h3>
      <div className="flex items-center gap-4">
        {qr && (
          <img
            src={qr}
            alt={t('published.qrAlt')}
            width={320}
            height={320}
            className="size-28 shrink-0 rounded-md border-3 border-ink sm:size-36"
          />
        )}
        <div className="min-w-0">
          <p className="text-body">{t('published.hint')}</p>
          <p className="mt-1 font-display text-label font-bold break-all select-all">{url}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          onClick={() => {
            navigator.clipboard?.writeText(url).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }}
        >
          {copied ? t('wizard.copiedLink') : t('wizard.copyShareLink')}
        </Button>
        <Link href={sharePath} className={buttonClass('danger')}>
          {t('wizard.openEpisode')}
        </Link>
      </div>
    </motion.section>
  )
}
