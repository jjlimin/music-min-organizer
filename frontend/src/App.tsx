import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import AdminLayout from './components/AdminLayout.tsx'
import LoginPage from './pages/LoginPage.tsx'
import EventsPage from './pages/EventsPage.tsx'
import SongsPage from './pages/SongsPage.tsx'
import SettingsPage from './pages/SettingsPage.tsx'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/admin" replace />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<EventsPage />} />
          <Route path="songs" element={<SongsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<p className="page">Page not found.</p>} />
      </Routes>
    </BrowserRouter>
  )
}
