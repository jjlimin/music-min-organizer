import userEvent from '@testing-library/user-event'
import { Route } from 'react-router'
import TeamEvent from '../pages/team/TeamEvent.tsx'
import TeamHome from '../pages/team/TeamHome.tsx'
import TeamLayout from '../pages/team/TeamLayout.tsx'
import TeamSettings from '../pages/team/TeamSettings.tsx'
import TeamSong from '../pages/team/TeamSong.tsx'
import TeamSongs, { TeamLibrarySong } from '../pages/team/TeamSongs.tsx'
import { fakeApi, type Routes } from './fakeApi.ts'
import { renderRoutes } from './render.tsx'

export const TOKEN = 'tok123'
export const TEAM_API = `/api/team/${TOKEN}`

/**
 * Opens the team view at `url` with the same routes as App.tsx, so the layout (token check,
 * sidebar) wraps every team page like in the real app. The layout always loads the event
 * list; pass `events` for it, or override the route in `routes`.
 */
export function openTeam(url: string, routes: Routes = {}) {
  const api = fakeApi({ [`GET ${TEAM_API}/events`]: [], ...routes })
  renderRoutes(
    <Route path="/t/:token" element={<TeamLayout />}>
      <Route index element={<TeamHome />} />
      <Route path="events/:eventId" element={<TeamEvent />} />
      <Route path="events/:eventId/items/:itemId" element={<TeamSong />} />
      <Route path="songs" element={<TeamSongs />} />
      <Route path="songs/:songId" element={<TeamLibrarySong />} />
      <Route path="settings" element={<TeamSettings />} />
    </Route>,
    url,
  )
  return { api, user: userEvent.setup() }
}
