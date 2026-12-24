import type { Staging } from '@ep/contracts'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { clipUrl, useClipFile } from '../library/useFilming.ts'
import { StageCard } from './StageCard.tsx'

interface BeforeLineProps extends Pick<Staging, 'clip' | 'card'> {
  hasSound: boolean
  onDone: () => void
}

/** What fills the screen before a line is said: its clip first, then its card. */
export function BeforeLine({ clip, card, hasSound, onDone }: BeforeLineProps) {
  const [isSeen, setSeen] = useState(!clip)
  if (clip && !isSeen)
    return (
      <StageClip clip={clip} hasSound={hasSound} onDone={() => (card ? setSeen(true) : onDone())} />
    )
  return card ? <StageCard text={card} onDone={onDone} /> : null
}

/** A clip that cannot be shown is skipped: the story does not wait for it. */
function StageClip({
  clip,
  hasSound,
  onDone,
}: {
  clip: string
  hasSound: boolean
  onDone: () => void
}) {
  const { t } = useTranslation('solo')
  const file = useClipFile(clipUrl(clip))
  const film = useRef<HTMLVideoElement>(null)
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })
  useEffect(() => {
    if (file === 'gone') return done.current()
    const video = film.current
    if (!video) return
    // Some browsers only start a film with sound after a tap, but always without.
    video.play().catch(() => {
      video.muted = true
      video.play().catch(() => done.current())
    })
  }, [file])
  return (
    <div className="absolute inset-0 z-30 bg-ink">
      {file !== 'loading' && file !== 'gone' && (
        <video
          ref={film}
          src={file}
          muted={!hasSound}
          playsInline
          onEnded={onDone}
          onError={onDone}
          className="size-full object-contain landscape:object-cover"
        />
      )}
      {file === 'loading' && (
        <p
          role="status"
          className="absolute inset-0 flex items-center justify-center font-display text-lead font-bold text-cream motion-safe:animate-pulse"
        >
          {t('clipLoading')}
        </p>
      )}
      <Button
        size="sm"
        variant="secondary"
        onClick={onDone}
        className="absolute right-4 bottom-6 sm:right-6"
      >
        {t('clipSkip')}
      </Button>
    </div>
  )
}
