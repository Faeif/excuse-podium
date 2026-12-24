import type { StoryPlays } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Meter, type MeterTone } from '../../ui/Meter.tsx'
import { Modal } from '../../ui/Modal.tsx'
import { fetchPlays } from '../create/madeStories.ts'

interface PlaysDialogProps {
  id: string
  title: string
  onClose: () => void
}

/** How a published story does: how many finish it, how it ends, and where people leave. */
export function PlaysDialog({ id, title, onClose }: PlaysDialogProps) {
  const { t } = useTranslation('studio')
  const [plays, setPlays] = useState<StoryPlays | 'loading' | 'failed'>('loading')
  useEffect(() => {
    let current = true
    fetchPlays(id).then(
      (loaded) => current && setPlays(loaded),
      () => current && setPlays('failed'),
    )
    return () => {
      current = false
    }
  }, [id])
  return (
    <Modal open title={title} onClose={onClose}>
      {typeof plays === 'string' ? (
        <p role="status">{t(`plays.${plays}`)}</p>
      ) : plays.plays === 0 ? (
        <p>{t('plays.none')}</p>
      ) : (
        <div className="flex flex-col gap-5">
          <p className="font-display text-lead font-bold">
            {t('plays.summary', {
              count: plays.plays,
              percent: Math.round((plays.finished / plays.plays) * 100),
            })}
          </p>
          <Counts
            title={t('plays.endings')}
            rows={plays.endings}
            of={plays.finished}
            tone="saved"
          />
          <Counts title={t('plays.stops')} rows={plays.stops} of={plays.plays} tone="onair" />
          {plays.remixes > 0 && <p>{t('plays.remixes', { count: plays.remixes })}</p>}
        </div>
      )}
    </Modal>
  )
}

interface CountsProps {
  title: string
  rows: StoryPlays['endings']
  of: number
  tone: MeterTone
}

function Counts({ title, rows, of, tone }: CountsProps) {
  if (rows.length === 0) return null
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-display text-label font-bold text-cream-dim">{title}</h3>
      {rows
        .toSorted((a, b) => b.count - a.count)
        .map(({ id, name, count }) => (
          <Meter key={id} label={name} value={count} max={of} tone={tone} />
        ))}
    </section>
  )
}
