import { Suspense, useEffect } from 'react'
import { Redirect, Route, Router, Switch, useLocation } from 'wouter'
import { captureFirstTouchAttribution } from '../lib/analytics.ts'
import { AppShell } from '../ui/AppShell.tsx'
import { BrandLogo } from '../ui/BrandLogo.tsx'
import {
  getAppLocale,
  resolveLocalePrefixFromPath,
  setAppLocale,
  syncSeoLocaleTags,
} from './i18n.ts'
import { lazyPage } from './lazyPage.ts'
import {
  CasePage,
  ChallengePage,
  CommunityPage,
  ConnectPage,
  CreatePage,
  CreatorPage,
  DraftPlayPage,
  EpisodesPage,
  HostRoomPage,
  InboxPage,
  LibraryPage,
  LoginPage,
  MadeStoryPage,
  MyEpisodesPage,
  NotFoundPage,
  OpenRoomsPage,
  PhoneJoinPage,
  PrivacyPage,
  ReviewPage,
  RoomSetupPage,
  SettingsPage,
  SharedEpisodePage,
  SoloPlayPage,
  SoloWatchPage,
  StoryDetailPage,
  StudioPage,
  SwipePage,
  TermsPage,
  TrophiesPage,
  warmPrimaryRoutes,
} from './prefetch.ts'

const CreatorGuidePage = lazyPage('CreatorGuidePage', () => import('../pages/CreatorGuidePage.tsx'))
const OnboardingPage = lazyPage('OnboardingPage', () => import('../pages/OnboardingPage.tsx'))
const EventsPage = lazyPage('EventsPage', () => import('../pages/EventsPage.tsx'))
const SubprocessorsPage = lazyPage(
  'SubprocessorsPage',
  () => import('../pages/SubprocessorsPage.tsx'),
)
const CommunityGuidelinesPage = lazyPage(
  'CommunityGuidelinesPage',
  () => import('../pages/CommunityGuidelinesPage.tsx'),
)
const InboxScenePage = lazyPage('InboxScenePage', () => import('../pages/InboxScenePage.tsx'))
const SoulsPage = lazyPage('SoulsPage', () => import('../pages/SoulsPage.tsx'))
const MyProfilePage = lazyPage('MyProfilePage', () => import('../pages/ProfileRedirectPage.tsx'))
const HandleProfilePage = lazyPage(
  'HandleProfilePage',
  () => import('../pages/ProfileRedirectPage.tsx'),
)
const StudioPreviewSandboxPage = lazyPage(
  'StudioPreviewSandboxPage',
  () => import('../pages/StudioPreviewSandboxPage.tsx'),
)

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
if (typeof window !== 'undefined') {
  window.addEventListener('pushState', () => window.scrollTo(0, 0))
}

export function AppRouter() {
  const [rawLocation] = useLocation()
  const {
    locale: urlLocale,
    prefix,
    strippedPath,
  } = resolveLocalePrefixFromPath(
    typeof window !== 'undefined' ? window.location.pathname : rawLocation,
  )
  const activeLocale = urlLocale ?? getAppLocale()

  useEffect(() => {
    captureFirstTouchAttribution()
    if (urlLocale && urlLocale !== getAppLocale()) {
      setAppLocale(urlLocale)
    }
    syncSeoLocaleTags(strippedPath, activeLocale)
  }, [urlLocale, strippedPath, activeLocale])

  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(warmPrimaryRoutes, { timeout: 2_500 })
      return () => win.cancelIdleCallback?.(id)
    }
    const timer = window.setTimeout(warmPrimaryRoutes, 1_200)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <Router base={prefix ?? ''}>
      <AppShell>
        <Suspense fallback={<PageOnItsWay />}>
          <Switch>
            <Route path="/" component={EpisodesPage} />
            <Route path="/party">
              <Redirect to="/?genre=friends" replace />
            </Route>
            {StagePreview && <Route path="/preview" component={StagePreview} />}
            <Route path="/studio-preview" component={StudioPreviewSandboxPage} />
            <Route path="/login" component={LoginPage} />
            <Route path="/onboarding" component={OnboardingPage} />
            <Route path="/events" component={EventsPage} />
            <Route path="/events/:slug" component={EventsPage} />
            <Route path="/explore">
              <Redirect to="/episodes" replace />
            </Route>
            <Route path="/episodes" component={EpisodesPage} />
            <Route path="/episodes/mine" component={MyEpisodesPage} />
            <Route path="/episodes/:id">
              {(params) => <Redirect to={`/stories/${params.id}`} replace />}
            </Route>
            <Route path="/stories/:id" component={StoryDetailPage} />
            <Route path="/cases/:id" component={CasePage} />
            <Route path="/stories/:id/play" component={SoloPlayPage} />
            <Route path="/trophies" component={TrophiesPage} />
            <Route path="/souls" component={SoulsPage} />
            <Route path="/chat" component={InboxPage} />
            <Route path="/inbox" component={InboxPage} />
            <Route path="/inbox/:storyId/scene" component={InboxScenePage} />
            <Route path="/challenge/:id" component={ChallengePage} />
            <Route path="/watch/:code" component={SoloWatchPage} />
            <Route path="/shared/:slug" component={SharedEpisodePage} />
            <Route path="/s/:slug" component={MadeStoryPage} />
            <Route path="/community" component={CommunityPage} />
            <Route path="/feed">
              <Redirect to="/community" replace />
            </Route>
            <Route path="/me" component={MyProfilePage} />
            <Route path={/^\/@([a-z0-9._-]+)\/?$/i} component={HandleProfilePage} />
            <Route path="/c/:id" component={CreatorPage} />
            <Route path="/rooms" component={OpenRoomsPage} />
            <Route path="/swipe" component={SwipePage} />
            <Route path="/review" component={ReviewPage} />
            <Route path="/library" component={LibraryPage} />
            <Route path="/create" component={CreatePage} />
            <Route path="/create/guide" component={CreatorGuidePage} />
            <Route path="/create/guide/:section" component={CreatorGuidePage} />
            <Route path="/docs" component={CreatorGuidePage} />
            <Route path="/docs/:section" component={CreatorGuidePage} />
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
            <Route path="/community-guidelines" component={CommunityGuidelinesPage} />
            <Route path="/privacy/subprocessors" component={SubprocessorsPage} />
            <Route path="/privacy" component={PrivacyPage} />
            <Route component={NotFoundPage} />
          </Switch>
        </Suspense>
      </AppShell>
    </Router>
  )
}
