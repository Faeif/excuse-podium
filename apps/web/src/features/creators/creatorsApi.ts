import {
  CreatorPage,
  type CreatorProfile,
  CreatorRanking,
  FollowedPenNames,
  GiftResult,
  type Locale,
  OwnCreator,
  PopularStories,
  StoryStanding,
} from '@ep/contracts'
import { call } from '../create/madeStories.ts'

const creator = (id: string) => `/api/creators/${encodeURIComponent(id)}`
const shared = (slug: string) => `/api/shared-stories/${encodeURIComponent(slug)}`
const catalog = (story: string) => `/api/catalog/${encodeURIComponent(story)}`
const onOff = (isOn: boolean) => (isOn ? 'PUT' : 'DELETE')

export const fetchOwnCreator = async (opts?: { ensure?: boolean }) =>
  OwnCreator.parse(await call(opts?.ensure ? '/api/creator?ensure=1' : '/api/creator'))
export const saveCreator = async (profile: CreatorProfile) =>
  OwnCreator.parse(await call('/api/creator', 'PUT', profile))

export const fetchCreator = async (id: string, locale: Locale) =>
  CreatorPage.parse(await call(`${creator(id)}?locale=${locale}`))
export const fetchCreators = async (locale: Locale) =>
  CreatorRanking.parse(await call(`/api/creators?locale=${locale}`))
export const fetchPopular = async () => PopularStories.parse(await call('/api/popular-stories'))

export const fetchStanding = async (slug: string) =>
  StoryStanding.parse(await call(`${shared(slug)}/standing`))
export const fetchCatalogStanding = async (story: string, locale: Locale) =>
  StoryStanding.parse(await call(`${catalog(story)}/standing?locale=${locale}`))
export const setCatalogHeart = (story: string, isOn: boolean) =>
  call(`${catalog(story)}/heart`, onOff(isOn))
export const fetchFollowedPenNames = async () =>
  FollowedPenNames.parse(await call('/api/followed-pen-names'))
export const setHeart = (slug: string, isOn: boolean) => call(`${shared(slug)}/heart`, onOff(isOn))
export const setFollowing = (id: string, isOn: boolean) =>
  call(`${creator(id)}/follow`, onOff(isOn))

/** `key` stays the same for one present, so trying again never pays twice. */
export const giveGift = async (id: string, key: string) =>
  GiftResult.parse(await call(`${creator(id)}/gift`, 'POST', undefined, key))
