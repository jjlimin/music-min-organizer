import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { CalendarDays, LogOut, Music, Settings } from 'lucide-react'
import { api, ApiError } from '../api.ts'

const NAV = [
  { to: '/admin', label: 'Events', icon: CalendarDays, end: true },
  { to: '/admin/songs', label: 'Songs', icon: Music, end: false },
  { to: '/admin/settings', label: 'Settings', icon: Settings, end: false },
]

export default function AdminLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<{ admin: boolean }>('/api/auth/me') })

  if (me.isPending) return <p className="page muted">Loading…</p>
  if (me.error instanceof ApiError && me.error.status === 401) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  if (me.isError) return <p className="page error">Can't reach the server: {me.error.message}</p>

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' })
    queryClient.clear()
    navigate('/login')
  }

  return (
    <div className="admin">
      {/* Left sidebar on desktop, bottom tab bar on phones (same markup, CSS switches the layout). */}
      <nav className="sidebar" aria-label="Main">
        <span className="sidebar-brand" aria-hidden="true">♪</span>
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className="nav-item">
            <Icon size={22} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
        <button type="button" className="nav-item nav-logout" onClick={logout}>
          <LogOut size={22} aria-hidden="true" />
          <span>Log out</span>
        </button>
      </nav>
      <main className="page">
        <Outlet />
      </main>
    </div>
  )
}
