import { Route, Switch } from 'wouter'
import { CreatePage } from '../pages/CreatePage.tsx'
import { EpisodeDetailPage } from '../pages/EpisodeDetailPage.tsx'
import { EpisodesPage } from '../pages/EpisodesPage.tsx'
import { HostRoomPage } from '../pages/HostRoomPage.tsx'
import { PhoneJoinPage } from '../pages/PhoneJoinPage.tsx'
import { PrivacyPage } from '../pages/PrivacyPage.tsx'
import { RoomSetupPage } from '../pages/RoomSetupPage.tsx'
import { SettingsPage } from '../pages/SettingsPage.tsx'
import { StagePreview } from '../stage/StagePreview.tsx'

export function AppRouter() {
  return (
    <Switch>
      {/* Keep interactive StagePreview on / until [GP-03] Home replaces it (preserves W1 E2E) */}
      <Route path="/" component={StagePreview} />
      <Route path="/preview" component={StagePreview} />
      <Route path="/episodes" component={EpisodesPage} />
      <Route path="/episodes/:id" component={EpisodeDetailPage} />
      <Route path="/create" component={CreatePage} />
      <Route path="/room/:code/setup" component={RoomSetupPage} />
      <Route path="/room/:code" component={HostRoomPage} />
      <Route path="/j/:code" component={PhoneJoinPage} />
      <Route path="/settings" component={SettingsPage} />
      <Route path="/privacy" component={PrivacyPage} />
      <Route>{() => <StagePreview />}</Route>
    </Switch>
  )
}
