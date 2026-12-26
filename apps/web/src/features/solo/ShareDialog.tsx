import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { playSound } from '../../sfx/sfx.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Modal } from '../../ui/Modal.tsx'
import { drawShareCard, type SharedLine } from './shareCard.ts'

const FILE = 'excuse.jpg'

/** Shows the picture before it leaves the device. */
export function ShareDialog({ line, onClose }: { line: SharedLine; onClose: () => void }) {
  const { t } = useTranslation('solo')
  const [picture, setPicture] = useState<{ url: string; file: File }>()
  const [hasFailed, setFailed] = useState(false)
  useEffect(() => {
    let url = ''
    let isOpen = true
    drawShareCard(line, { you: t('you'), invite: t('share.invite') })
      .then((blob) => {
        if (!isOpen) return
        url = URL.createObjectURL(blob)
        playSound({ id: 'shutter' })
        setPicture({ url, file: new File([blob], FILE, { type: blob.type }) })
      })
      .catch(() => setFailed(true))
    return () => {
      isOpen = false
      URL.revokeObjectURL(url)
    }
  }, [line, t])
  const canShare = picture && navigator.canShare?.({ files: [picture.file] })
  return (
    <Modal open title={t('share.title')} onClose={onClose}>
      <div className="flex flex-col items-center gap-4">
        {picture ? (
          <motion.img
            initial={{ filter: 'brightness(4)', scale: 0.9, rotate: -4 }}
            animate={{ filter: 'brightness(1)', scale: 1, rotate: 0 }}
            transition={{ duration: 0.6 }}
            src={picture.url}
            alt={line.say}
            width={1080}
            height={1920}
            className="h-[52dvh] w-auto rounded-card border-3 border-ink"
          />
        ) : (
          <p role="status" className="py-16 text-body text-cream-dim">
            {t(hasFailed ? 'share.failed' : 'share.drawing')}
          </p>
        )}
        {picture && (
          <div className="flex flex-wrap justify-center gap-3">
            {canShare && (
              <Button
                // Closing the share sheet is no mistake.
                onClick={() =>
                  void navigator.share({ files: [picture.file] }).catch(() => undefined)
                }
              >
                {t('share.send')}
              </Button>
            )}
            <a href={picture.url} download={FILE} className={buttonClass('secondary')}>
              {t('share.save')}
            </a>
          </div>
        )}
      </div>
    </Modal>
  )
}
