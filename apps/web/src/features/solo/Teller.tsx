import { assetUrl, hasAsset } from '@ep/assets'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Face } from './phone/PhoneApps.tsx'

/** Words in front of the place they are about. */
export function InFrontOf({ backdrop, children }: { backdrop?: string; children: ReactNode }) {
  return (
    <div className="relative w-full max-w-2xl overflow-hidden rounded-card border-3 border-ink bg-ink px-4 py-12 md:px-6 md:py-16">
      {backdrop && hasAsset(backdrop) && (
        <img
          src={assetUrl(backdrop, 720)}
          alt=""
          className="absolute inset-0 size-full object-cover opacity-45"
        />
      )}
      <div className="relative flex flex-col gap-3">{children}</div>
    </div>
  )
}

/** The cat who tells what happened and what is coming. He is never in the middle of a scene. */
export function Teller({ children }: { children: ReactNode }) {
  const { t } = useTranslation('solo')
  return (
    <div className="flex w-full items-end gap-3 text-left">
      <motion.span
        initial={{ y: 40, rotate: -12, opacity: 0 }}
        animate={{ y: [40, -8, 0], rotate: [-12, 6, 0], opacity: 1 }}
        transition={{ duration: 0.6 }}
        className="shrink-0"
      >
        <Face name={t('teller')} portrait="avatar.x1-cat" size="size-16 md:size-20" />
      </motion.span>
      <motion.p
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 20, delay: 0.35 }}
        className="min-w-0 flex-1 origin-bottom-left rounded-card rounded-bl-none border-3 border-ink bg-cream p-4 text-lead text-ink"
      >
        {children}
      </motion.p>
    </div>
  )
}
