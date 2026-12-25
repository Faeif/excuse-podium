import type { CreatedStory, ReviewDecision, ReviewItem } from '@ep/contracts'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { fetchReviews, sendDecision } from '../features/community/listings.ts'
import { SaveRejected } from '../features/create/savedEpisodes.ts'
import { RowBones } from '../ui/Bones.tsx'
import { Button, buttonClass, Pill, StageFrame } from '../ui/index.ts'
import { NotFoundPage } from './NotFoundPage.tsx'

const REASON_LETTERS = 300

type Queue = 'loading' | 'failed' | 'missing' | ReviewItem[]

/** Where reviewers read what is waiting. Everyone else gets the page for wrong links. */
export function ReviewPage() {
  const { t } = useTranslation('create')
  const [queue, setQueue] = useState<Queue>('loading')
  const load = useCallback(() => {
    fetchReviews().then(setQueue, (error: unknown) =>
      setQueue(error instanceof SaveRejected && error.status === 404 ? 'missing' : 'failed'),
    )
  }, [])
  useEffect(load, [load])
  if (queue === 'missing') return <NotFoundPage />
  return (
    <StageFrame>
      <h1 className="font-display text-display font-bold text-cream">{t('review.heading')}</h1>
      {queue === 'loading' ? (
        <RowBones label={t('review.loading')} count={3} className="mt-6 flex flex-col gap-5" />
      ) : Array.isArray(queue) && queue.length > 0 ? (
        <ul className="mt-6 flex flex-col gap-5">
          {queue.map((item) => (
            <ReviewCard key={`${item.slug}-${item.version}`} item={item} onDecided={load} />
          ))}
        </ul>
      ) : (
        <p role="status" className="py-12 text-center text-lead text-cream-dim">
          {t(Array.isArray(queue) ? 'review.empty' : 'review.failed')}
        </p>
      )}
    </StageFrame>
  )
}

function ReviewCard({ item, onDecided }: { item: ReviewItem; onDecided: () => void }) {
  const { t } = useTranslation('create')
  const { slug, version, state, story, reports } = item
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState<'no' | 'yes' | 'failed'>('no')
  const decide = async (decision: ReviewDecision['decision']) => {
    setSending('yes')
    const why = reason.replace(/\s+/g, ' ').trim()
    try {
      await sendDecision(slug, { version, decision, ...(why && { reason: why }) })
      onDecided()
    } catch {
      setSending('failed')
    }
  }
  const isBusy = sending === 'yes'
  return (
    <li className="flex flex-col gap-4 rounded-card border-3 border-ink bg-ink-soft p-5 text-cream">
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-display text-title font-bold">{story.title}</h2>
        {story.adult && <Pill tone="onair">{t('age.badge')}</Pill>}
        {story.effects && <Pill tone="marquee">{t('review.hasCode')}</Pill>}
        <Pill>{t(state === 'waiting' ? 'review.asked' : 'review.onlyReported')}</Pill>
      </header>
      <p className="text-body text-cream-dim">{story.tagline}</p>
      {reports.length > 0 && (
        <ul aria-label={t('review.reports')} className="rounded-md bg-ink p-3 text-small">
          {reports.map(({ kind, note }, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the list never changes on the page
            <li key={index}>
              <strong className="text-onair">{t(`report.kinds.${kind}`)}</strong> {note}
            </li>
          ))}
        </ul>
      )}
      <WholeStory story={story} />
      <label className="flex flex-col gap-1 font-display text-caption font-bold text-cream-dim">
        {t('review.reason')}
        <input
          value={reason}
          maxLength={REASON_LETTERS}
          onChange={(event) => setReason(event.target.value)}
          className="min-h-11 rounded-md border-2 border-cream/20 bg-ink px-3 font-body text-body font-normal text-cream focus-visible:outline-3 focus-visible:outline-cream"
        />
      </label>
      {sending === 'failed' && (
        <p role="alert" className="text-label font-bold text-onair">
          {t('review.changed')}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {state === 'waiting' ? (
          <Button disabled={isBusy} onClick={() => void decide('list')}>
            {t('review.list')}
          </Button>
        ) : (
          <Button disabled={isBusy} onClick={() => void decide('keep')}>
            {t('review.keep')}
          </Button>
        )}
        <a
          href={`/s/${slug}`}
          target="_blank"
          rel="noreferrer"
          className={buttonClass('secondary')}
        >
          {t('review.play')}
        </a>
        <Button variant="secondary" disabled={isBusy} onClick={() => void decide('refuse')}>
          {t('review.refuse')}
        </Button>
        <Button variant="danger" disabled={isBusy} onClick={() => void decide('block')}>
          {t('review.block')}
        </Button>
      </div>
    </li>
  )
}

/** Everything the story can say, also on ways a reviewer would not find by playing. */
function WholeStory({ story }: { story: CreatedStory }) {
  const { t } = useTranslation('create')
  const { cast, scenes, endings, effects = [] } = story
  const nameOf = (who?: string) => cast.find(({ id }) => id === who)?.name
  return (
    <details className="rounded-md bg-ink p-3">
      <summary className="min-h-11 cursor-pointer content-center font-display text-label font-bold">
        {t('review.read')}
      </summary>
      <div className="flex max-h-96 flex-col gap-3 overflow-y-auto pt-2 text-small">
        {cast.map(({ id, name, about, secret }) => (
          <p key={id}>
            <strong>{name}</strong> {about} {secret}
          </p>
        ))}
        {scenes.map(({ id, name, lines, after }) => (
          <section key={id}>
            <h3 className="font-display font-bold text-marquee">{name}</h3>
            {lines.map(({ who, say }, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the story does not change while it is read
              <p key={index}>
                {who && <strong>{nameOf(who)}: </strong>}
                {say}
              </p>
            ))}
            {after.kind === 'ask' && (
              <p className="text-cream-dim">
                {after.prompt} {after.options.map(({ label }) => label).join(' / ')}
              </p>
            )}
          </section>
        ))}
        {endings.map(({ id, title, text }) => (
          <p key={id}>
            <strong>{title}</strong> {text}
          </p>
        ))}
        {effects.map(({ id, name, code }) => (
          <section key={id}>
            <h3 className="font-display font-bold text-onair">{name}</h3>
            <pre className="overflow-x-auto text-caption whitespace-pre-wrap">{code}</pre>
          </section>
        ))}
      </div>
    </details>
  )
}
