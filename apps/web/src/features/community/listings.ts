import {
  ListedPage,
  type Locale,
  type ReviewDecision,
  ReviewItem,
  StoryListing,
  type StoryReport,
} from '@ep/contracts'
import { z } from 'zod'
import { call, mine } from '../create/madeStories.ts'

const shared = (slug: string) => `/api/shared-stories/${encodeURIComponent(slug)}`

export interface ListedQuery {
  genre?: string
  /** Only creators this person follows. */
  following?: '1'
}

export const fetchListed = async (locale: Locale, query: ListedQuery, after?: string) =>
  ListedPage.parse(
    await call(
      `/api/listed-stories?${new URLSearchParams({ locale, ...query, ...(after && { after }) })}`,
    ),
  )

export const fetchListing = async (id: string) =>
  StoryListing.parse(await call(`${mine(id)}/listing`))
export const askForListing = async (id: string) =>
  StoryListing.parse(await call(`${mine(id)}/listing`, 'PUT'))
export const leaveListing = async (id: string) =>
  StoryListing.parse(await call(`${mine(id)}/listing`, 'DELETE'))

export const reportStory = (slug: string, report: StoryReport) =>
  call(`${shared(slug)}/report`, 'POST', report)

export const fetchReviews = async () => z.array(ReviewItem).parse(await call('/api/story-reviews'))
export const sendDecision = (slug: string, decision: ReviewDecision) =>
  call(`/api/story-reviews/${encodeURIComponent(slug)}`, 'POST', decision)
