import { Suspense } from 'react'
import { Redirect, Route, Switch } from 'wouter'
import { HomePage } from '../features/entry/HomePage.tsx'
import { AppShell } from '../ui/AppShell.tsx'
import { BrandLogo } from '../ui/BrandLogo.tsx'
import { lazyPage } from './lazyPage.ts'

const DraftPlayPage = lazyPage('DraftPlayPage', () => import('../pages/DraftPlayPage.tsx'))
const MadeStoryPage = lazyPage('MadeStoryPage', () => import('../pages/MadeStoryPage.tsx'))
const StudioPage = lazyPage('StudioPage', () => import('../pages/StudioPage.tsx'))
const CommunityPage = lazyPage('CommunityPage', () => import('../pages/CommunityPage.tsx'))
const ReviewPage = lazyPage('ReviewPage', () => import('../pages/ReviewPage.tsx'))
const ConnectPage = lazyPage('ConnectPage', () => import('../pages/ConnectPage.tsx'))
const CreatorPage = lazyPage('CreatorPage', () => import('../pages/CreatorPage.tsx'))
const SwipePage = lazyPage('SwipePage', () => import('../pages/SwipePage.tsx'))
const CreatePage = lazyPage('CreatePage', () => import('../pages/CreatePage.tsx'))
const EpisodeDetailPage = lazyPage(
  'EpisodeDetailPage',
  () => import('../pages/EpisodeDetailPage.tsx'),
)
const EpisodesPage = lazyPage('EpisodesPage', () => import('../pages/EpisodesPage.tsx'))
const MyEpisodesPage = lazyPage('MyEpisodesPage', () => import('../pages/MyEpisodesPage.tsx'))
const OpenRoomsPage = lazyPage('OpenRoomsPage', () => import('../pages/OpenRoomsPage.tsx'))
const HostRoomPage = lazyPage('HostRoomPage', () => import('../pages/HostRoomPage.tsx'))
const LibraryPage = lazyPage('LibraryPage', () => import('../pages/LibraryPage.tsx'))
const LoginPage = lazyPage('LoginPage', () => import('../features/entry/LoginPage.tsx'))
const NotFoundPage = lazyPage('NotFoundPage', () => import('../pages/NotFoundPage.tsx'))
const PhoneJoinPage = lazyPage('PhoneJoinPage', () => import('../pages/PhoneJoinPage.tsx'))
const PrivacyPage = lazyPage('PrivacyPage', () => import('../pages/PrivacyPage.tsx'))
const RoomSetupPage = lazyPage('RoomSetupPage', () => import('../pages/RoomSetupPage.tsx'))
const SettingsPage = lazyPage('SettingsPage', () => import('../pages/SettingsPage.tsx'))
const TermsPage = lazyPage('TermsPage', () => import('../pages/TermsPage.tsx'))
const SharedEpisodePage = lazyPage(
  'SharedEpisodePage',
  () => import('../pages/SharedEpisodePage.tsx'),
)
const StoryDetailPage = lazyPage('StoryDetailPage', () => import('../pages/StoryDetailPage.tsx'))
const CasePage = lazyPage('CasePage', () => import('../pages/CasePage.tsx'))
const SoloPlayPage = lazyPage('SoloPlayPage', () => import('../pages/SoloPlayPage.tsx'))
const TrophiesPage = lazyPage('TrophiesPage', () => import('../pages/TrophiesPage.tsx'))
const InboxPage = lazyPage('InboxPage', () => import('../pages/InboxPage.tsx'))
const ChallengePage = lazyPage('ChallengePage', () => import('../pages/ChallengePage.tsx'))
const SoloWatchPage = lazyPage('SoloWatchPage', () => import('../pages/SoloWatchPage.tsx'))
const StagePreview = import.meta.env.DEV
  ? lazyPage('StagePreview', () => import('../stage/StagePreview.tsx'))
  : null

/** Any page may be behind it, so it promises none in particular. */
const PageOnItsWay = () => (
  <div className="flex min-h-dvh animate-bone items-center justify-center bg-ink motion-reduce:animate-bone-still">
    <BrandLogo />
  </div>
)

/** A page somebody opens starts at its top. Going back stays with the browser. */
window.addEventListener('pushState', () => window.scrollTo(0, 0))

export function AppRouter() {
  return (
    <AppShell>
      <Suspense fallback={<PageOnItsWay />}>
        <Switch>
          <Route path="/" component={HomePage} />
          {StagePreview && <Route path="/preview" component={StagePreview} />}
          <Route path="/login" component={LoginPage} />
          <Route path="/episodes" component={EpisodesPage} />
          <Route path="/episodes/mine" component={MyEpisodesPage} />
          <Route path="/episodes/:id" component={EpisodeDetailPage} />
          <Route path="/stories/:id" component={StoryDetailPage} />
          <Route path="/cases/:id" component={CasePage} />
          <Route path="/stories/:id/play" component={SoloPlayPage} />
          <Route path="/trophies" component={TrophiesPage} />
          <Route path="/inbox" component={InboxPage} />
          <Route path="/challenge/:id" component={ChallengePage} />
          <Route path="/watch/:code" component={SoloWatchPage} />
          <Route path="/shared/:slug" component={SharedEpisodePage} />
          <Route path="/s/:slug" component={MadeStoryPage} />
          <Route path="/community" component={CommunityPage} />
          <Route path="/c/:id" component={CreatorPage} />
          <Route path="/rooms" component={OpenRoomsPage} />
          <Route path="/swipe" component={SwipePage} />
          <Route path="/review" component={ReviewPage} />
          <Route path="/library" component={LibraryPage} />
          <Route path="/create" component={CreatePage} />
          {/* Group episodes had a creator of their own once. */}
          <Route path="/create/party">
            <Redirect to="/create" replace />
          </Route>
          <Route path="/create/:id" component={StudioPage} />
          <Route path="/create/:id/play" component={DraftPlayPage} />
          <Route path="/room/:code/setup" component={RoomSetupPage} />
          <Route path="/room/:code" component={HostRoomPage} />
          <Route path="/j/:code" component={PhoneJoinPage} />
          <Route path="/settings" component={SettingsPage} />
          <Route path="/connect" component={ConnectPage} />
          <Route path="/terms" component={TermsPage} />
          <Route path="/privacy" component={PrivacyPage} />
          <Route component={NotFoundPage} />
        </Switch>
      </Suspense>
    </AppShell>
  )
}
