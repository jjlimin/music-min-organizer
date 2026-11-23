import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import AdminLayout from './components/AdminLayout.tsx'
import LoginPage from './pages/LoginPage.tsx'
import EventsPage from './pages/EventsPage.tsx'
import EventPage from './pages/EventPage.tsx'
import SongsPage from './pages/SongsPage.tsx'
import SongEditPage from './pages/SongEditPage.tsx'
import SettingsPage from './pages/SettingsPage.tsx'
import PrintLyricsPage from './pages/PrintLyricsPage.tsx'
import TeamLayout from './pages/team/TeamLayout.tsx'
import TeamHome from './pages/team/TeamHome.tsx'
import TeamEvent from './pages/team/TeamEvent.tsx'
import TeamSong from './pages/team/TeamSong.tsx'
import TeamSongs, { TeamLibrarySong } from './pages/team/TeamSongs.tsx'
import TeamSettings from './pages/team/TeamSettings.tsx'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/admin" replace />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<EventsPage />} />
          {/* Old bookmark: new events are created from the "+ New event" popup on the home screen. */}
          <Route path="events/new" element={<Navigate to="/admin" replace />} />
          <Route path="events/:id" element={<EventPage />} />
          <Route path="events/:id/print" element={<PrintLyricsPage />} />
          <Route path="songs" element={<SongsPage />} />
          <Route path="songs/:id" element={<SongEditPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route path="/t/:token" element={<TeamLayout />}>
          <Route index element={<TeamHome />} />
          <Route path="events/:eventId" element={<TeamEvent />} />
          <Route path="events/:eventId/items/:itemId" element={<TeamSong />} />
          <Route path="songs" element={<TeamSongs />} />
          <Route path="songs/:songId" element={<TeamLibrarySong />} />
          <Route path="settings" element={<TeamSettings />} />
        </Route>
        <Route path="*" element={<p className="page">Page not found.</p>} />
      </Routes>
    </BrowserRouter>
  )
}
