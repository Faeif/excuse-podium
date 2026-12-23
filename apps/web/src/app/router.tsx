import { Route, Switch } from 'wouter'
import { HomePage } from '../features/entry/HomePage.tsx'
import { CreatePage } from '../pages/CreatePage.tsx'
import { EpisodeDetailPage } from '../pages/EpisodeDetailPage.tsx'
import { EpisodesPage } from '../pages/EpisodesPage.tsx'
import { HostRoomPage } from '../pages/HostRoomPage.tsx'
import { NotFoundPage } from '../pages/NotFoundPage.tsx'
import { PhoneJoinPage } from '../pages/PhoneJoinPage.tsx'
import { PrivacyPage } from '../pages/PrivacyPage.tsx'
import { RoomSetupPage } from '../pages/RoomSetupPage.tsx'
import { SettingsPage } from '../pages/SettingsPage.tsx'
import { SharedEpisodePage } from '../pages/SharedEpisodePage.tsx'
import { StoryDetailPage } from '../pages/StoryDetailPage.tsx'
import { StagePreview } from '../stage/StagePreview.tsx'

export function AppRouter() {
  return (
    <Switch>
      <Route path="/" component={HomePage} />
      {import.meta.env.DEV && <Route path="/preview" component={StagePreview} />}
      <Route path="/episodes" component={EpisodesPage} />
      <Route path="/episodes/:id" component={EpisodeDetailPage} />
      <Route path="/stories/:id" component={StoryDetailPage} />
      <Route path="/shared/:slug" component={SharedEpisodePage} />
      <Route path="/create" component={CreatePage} />
      <Route path="/room/:code/setup" component={RoomSetupPage} />
      <Route path="/room/:code" component={HostRoomPage} />
      <Route path="/j/:code" component={PhoneJoinPage} />
      <Route path="/settings" component={SettingsPage} />
      <Route path="/privacy" component={PrivacyPage} />
      <Route component={NotFoundPage} />
    </Switch>
  )
}
