import type { OwnClip } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { removePicture } from './libraryApi.ts'
import { RemoveOwn } from './RemoveOwn.tsx'
import { urlOfClip, useClipFile } from './useFilming.ts'

/** The clips somebody had filmed, each opened when it is wanted. */
export function OwnClips({ clips, onChanged }: { clips: OwnClip[]; onChanged: () => void }) {
  const { t } = useTranslation('studio')
  if (clips.length === 0) return <p className="text-body text-cream-dim">{t('clip.empty')}</p>
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {clips.map((clip) => (
        <li key={clip.id} className="flex min-w-0 flex-col gap-1">
          <ClipTile clip={clip} />
          <p className="truncate font-display text-label font-bold">{clip.name}</p>
          <RemoveOwn
            name={clip.name}
            remove={(isSure) => removePicture(clip.id, isSure, 'clips')}
            onRemoved={onChanged}
          />
        </li>
      ))}
    </ul>
  )
}

function ClipTile({ clip }: { clip: OwnClip }) {
  const { t } = useTranslation('studio')
  const [isOpen, setOpen] = useState(false)
  if (isOpen) return <ClipFilm clip={clip} />
  return (
    <div className="flex aspect-video items-center justify-center rounded-md border-3 border-ink bg-ink-soft">
      <Button
        variant="secondary"
        aria-label={t('clip.watch', { name: clip.name })}
        onClick={() => setOpen(true)}
      >
        <span aria-hidden="true">▶</span>
      </Button>
    </div>
  )
}

/** One clip to look at, with the usual controls. */
export function ClipFilm({ clip }: { clip: OwnClip }) {
  const { t } = useTranslation('studio')
  const file = useClipFile(urlOfClip(clip))
  const frame = 'aspect-video w-full rounded-md border-3 border-ink bg-ink'
  if (file === 'loading' || file === 'gone')
    return (
      <p role="status" className={`flex items-center justify-center text-label ${frame}`}>
        {t(`clip.${file}`)}
      </p>
    )
  return (
    <video
      src={file}
      aria-label={clip.name}
      controls
      autoPlay
      muted
      playsInline
      className={frame}
    />
  )
}
