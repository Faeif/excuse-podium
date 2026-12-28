import type { CatalogListResponse, CatalogSummaryItem } from '@ep/contracts'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { StoryCard } from './StoryCard.tsx'
import { useGrowingList } from './useGrowingList.ts'

export const POSTER_GRID =
  'grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4 lg:grid-cols-5 2xl:grid-cols-7'
const ORDERS = ['forYou', 'easy', 'hard'] as const
type Order = (typeof ORDERS)[number]

function inOrder(items: CatalogSummaryItem[], order: Order): CatalogSummaryItem[] {
  if (order === 'forYou') return items
  const way = order === 'easy' ? 1 : -1
  return items.toSorted((a, b) => way * (a.difficulty - b.difficulty))
}

/** Many stories at once, more of them the further somebody scrolls. */
export function StoryGrid({
  title,
  items,
  seasons,
}: {
  title: string
  items: CatalogSummaryItem[]
  seasons: CatalogListResponse['seasons']
}) {
  const { t } = useTranslation()
  const [order, setOrder] = useState<Order>('forYou')
  const sorted = useMemo(() => inOrder(items, order), [items, order])
  const { shown, end, left, asks, goOn } = useGrowingList(sorted.length)
  return (
    <section aria-labelledby="all-stories" className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="all-stories"
            className="font-display text-title font-black text-cream italic sm:text-heading"
          >
            {title}
          </h2>
          <p className="text-label text-cream-dim">
            {t('pages.explore.count', { count: sorted.length })}
          </p>
        </div>
        <Choice
          label={t('pages.explore.order.label')}
          value={order}
          options={ORDERS.map((value) => ({ value, label: t(`pages.explore.order.${value}`) }))}
          onPick={setOrder}
        />
      </header>
      {sorted.length === 0 && (
        <p role="status" className="py-12 text-center text-lead text-cream-dim">
          {t('pages.catalog.empty')}
        </p>
      )}
      <ul className={POSTER_GRID}>
        {sorted.slice(0, shown).map((item) => (
          <li key={item.id}>
            <StoryCard item={item} seasons={seasons} />
          </li>
        ))}
      </ul>
      <div ref={end} />
      {asks && (
        <Button variant="secondary" className="self-center max-sm:w-full" onClick={goOn}>
          {t('pages.catalog.showMore', { count: left })}
        </Button>
      )}
    </section>
  )
}
