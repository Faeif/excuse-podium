import type { StoryListing } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { askForListing, fetchListing, leaveListing } from './listings.ts'

/** Where a published story stands with the public page, and the way onto it or off it. */
export function ListingRequest({ storyId }: { storyId: string }) {
  const { t } = useTranslation('create')
  const [listing, setListing] = useState<StoryListing>()
  const [state, setState] = useState<'idle' | 'sending' | 'failed'>('idle')
  useEffect(() => {
    let current = true
    // Where nobody reviews there is no public page, so there is nothing to show.
    fetchListing(storyId).then(
      (found) => current && setListing(found),
      () => {},
    )
    return () => {
      current = false
    }
  }, [storyId])
  if (!listing) return null
  const send = async (change: (id: string) => Promise<StoryListing>) => {
    setState('sending')
    try {
      setListing(await change(storyId))
      setState('idle')
    } catch {
      setState('failed')
    }
  }
  const isIn = listing.state === 'waiting' || listing.state === 'listed'
  return (
    <section className="flex flex-col items-start gap-2 rounded-md bg-ink p-4">
      <h3 className="font-display text-label font-bold">{t('listing.heading')}</h3>
      <p role="status" className="text-small text-cream-dim">
        {t(`listing.${listing.state}`)}
      </p>
      {listing.reason && <p className="text-small text-cream">“{listing.reason}”</p>}
      {state === 'failed' && (
        <p role="alert" className="text-label font-bold text-onair">
          {t('listing.failed')}
        </p>
      )}
      {(isIn || listing.state === 'link') && (
        <Button
          size="sm"
          variant="secondary"
          disabled={state === 'sending'}
          onClick={() => void send(isIn ? leaveListing : askForListing)}
        >
          {t(isIn ? 'listing.leave' : 'listing.ask')}
        </Button>
      )}
    </section>
  )
}
