import { type AssetId, hasAsset } from '@ep/assets'
import { motion } from 'motion/react'
import { ThingPicture } from './ThingPicture.tsx'

/** What is being talked about, large and over everybody's heads. */
export function HeldUp({ asset }: { asset: string }) {
  if (!hasAsset(asset)) return null
  return (
    <div
      aria-hidden="true"
      data-held-up
      className="pointer-events-none absolute inset-x-0 top-[6%] z-10 flex h-[46%] justify-center"
    >
      <motion.div
        initial={{ y: 60, scale: 0.4, rotate: -14, opacity: 0 }}
        animate={{ y: 0, scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 16 }}
        className="relative h-full before:absolute before:inset-[-18%] before:rounded-pill before:bg-radial before:from-cream/45 before:to-transparent before:to-70%"
      >
        <ThingPicture thing={{ asset: asset as AssetId, flat: true }} />
      </motion.div>
    </div>
  )
}
