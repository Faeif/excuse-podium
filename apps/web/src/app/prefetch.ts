import { lazyPage } from './lazyPage.ts'

export const DraftPlayPage = lazyPage('DraftPlayPage', () => import('../pages/DraftPlayPage.tsx'))
export const MadeStoryPage = lazyPage('MadeStoryPage', () => import('../pages/MadeStoryPage.tsx'))
export const StudioPage = lazyPage('StudioPage', () => import('../pages/StudioPage.tsx'))
export const CommunityPage = lazyPage('CommunityPage', () => import('../pages/CommunityPage.tsx'))
export const ReviewPage = lazyPage('ReviewPage', () => import('../pages/ReviewPage.tsx'))
export const ConnectPage = lazyPage('ConnectPage', () => import('../pages/ConnectPage.tsx'))
export const CreatorPage = lazyPage('CreatorPage', () => import('../pages/CreatorPage.tsx'))
export const SwipePage = lazyPage('SwipePage', () => import('../pages/SwipePage.tsx'))
export const CreatePage = lazyPage('CreatePage', () => import('../pages/CreatePage.tsx'))
export const EpisodeDetailPage = lazyPage(
  'EpisodeDetailPage',
  () => import('../pages/EpisodeDetailPage.tsx'),
)
export const EpisodesPage = lazyPage('EpisodesPage', () => import('../pages/EpisodesPage.tsx'))
export const MyEpisodesPage = lazyPage(
  'MyEpisodesPage',
  () => import('../pages/MyEpisodesPage.tsx'),
)
export const OpenRoomsPage = lazyPage('OpenRoomsPage', () => import('../pages/OpenRoomsPage.tsx'))
export const HostRoomPage = lazyPage('HostRoomPage', () => import('../pages/HostRoomPage.tsx'))
export const LibraryPage = lazyPage('LibraryPage', () => import('../pages/LibraryPage.tsx'))
export const LoginPage = lazyPage('LoginPage', () => import('../features/entry/LoginPage.tsx'))
export const NotFoundPage = lazyPage('NotFoundPage', () => import('../pages/NotFoundPage.tsx'))
export const PhoneJoinPage = lazyPage('PhoneJoinPage', () => import('../pages/PhoneJoinPage.tsx'))
export const PrivacyPage = lazyPage('PrivacyPage', () => import('../pages/PrivacyPage.tsx'))
export const RoomSetupPage = lazyPage('RoomSetupPage', () => import('../pages/RoomSetupPage.tsx'))
export const SettingsPage = lazyPage('SettingsPage', () => import('../pages/SettingsPage.tsx'))
export const TermsPage = lazyPage('TermsPage', () => import('../pages/TermsPage.tsx'))
export const SharedEpisodePage = lazyPage(
  'SharedEpisodePage',
  () => import('../pages/SharedEpisodePage.tsx'),
)
export const StoryDetailPage = lazyPage(
  'StoryDetailPage',
  () => import('../pages/StoryDetailPage.tsx'),
)
export const CasePage = lazyPage('CasePage', () => import('../pages/CasePage.tsx'))
export const SoloPlayPage = lazyPage('SoloPlayPage', () => import('../pages/SoloPlayPage.tsx'))
export const TrophiesPage = lazyPage('TrophiesPage', () => import('../pages/TrophiesPage.tsx'))
export const InboxPage = lazyPage('InboxPage', () => import('../pages/InboxPage.tsx'))
export const ChallengePage = lazyPage('ChallengePage', () => import('../pages/ChallengePage.tsx'))
export const SoloWatchPage = lazyPage('SoloWatchPage', () => import('../pages/SoloWatchPage.tsx'))

/** Prefetches the lazy JS chunk for a route on hover/focus/idle so tab switches feel instant. */
export function prefetchRoute(href: string): void {
  if (href === '/episodes' || href.startsWith('/episodes?')) EpisodesPage.preload()
  else if (href === '/episodes/mine') MyEpisodesPage.preload()
  else if (href.startsWith('/episodes/')) EpisodeDetailPage.preload()
  else if (href === '/create') CreatePage.preload()
  else if (href.startsWith('/create/')) StudioPage.preload()
  else if (href === '/settings') SettingsPage.preload()
  else if (href === '/rooms') OpenRoomsPage.preload()
  else if (href.startsWith('/stories/')) {
    if (href.endsWith('/play')) SoloPlayPage.preload()
    else StoryDetailPage.preload()
  } else if (href.includes('/setup')) RoomSetupPage.preload()
  else if (href === '/trophies') TrophiesPage.preload()
  else if (href === '/inbox') InboxPage.preload()
}

export function warmPrimaryRoutes(): void {
  EpisodesPage.preload()
  CreatePage.preload()
  SettingsPage.preload()
}
