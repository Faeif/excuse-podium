import {
  CreatorPage,
  type CreatorProfile,
  CreatorRanking,
  GiftResult,
  type Locale,
  OwnCreator,
  PopularStories,
  StoryStanding,
} from '@ep/contracts'
import { call } from '../create/madeStories.ts'

const creator = (id: string) => `/api/creators/${encodeURIComponent(id)}`
const shared = (slug: string) => `/api/shared-stories/${encodeURIComponent(slug)}`
const onOff = (isOn: boolean) => (isOn ? 'PUT' : 'DELETE')

export const fetchOwnCreator = async () => OwnCreator.parse(await call('/api/creator'))
export const saveCreator = async (profile: CreatorProfile) =>
  OwnCreator.parse(await call('/api/creator', 'PUT', profile))

export const fetchCreator = async (id: string, locale: Locale) =>
  CreatorPage.parse(await call(`${creator(id)}?locale=${locale}`))
export const fetchCreators = async (locale: Locale) =>
  CreatorRanking.parse(await call(`/api/creators?locale=${locale}`))
export const fetchPopular = async () => PopularStories.parse(await call('/api/popular-stories'))

export const fetchStanding = async (slug: string) =>
  StoryStanding.parse(await call(`${shared(slug)}/standing`))
export const setHeart = (slug: string, isOn: boolean) => call(`${shared(slug)}/heart`, onOff(isOn))
export const setFollowing = (id: string, isOn: boolean) =>
  call(`${creator(id)}/follow`, onOff(isOn))

/** `key` stays the same for one present, so trying again never pays twice. */
export const giveGift = async (id: string, key: string) =>
  GiftResult.parse(await call(`${creator(id)}/gift`, 'POST', undefined, key))
