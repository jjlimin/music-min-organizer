import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { api, ApiError } from '../api.ts'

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
      <header className="topbar">
        <span className="brand">Music Ministry</span>
        <nav>
          <NavLink to="/admin" end>Events</NavLink>
          <NavLink to="/admin/songs">Songs</NavLink>
          <NavLink to="/admin/settings">Settings</NavLink>
        </nav>
        <button className="link" onClick={logout}>Log out</button>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </div>
  )
}
