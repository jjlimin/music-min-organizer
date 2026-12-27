import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router'
import { describe, expect, it } from 'vitest'
import { apiError, fakeApi, type Routes } from '../test/fakeApi.ts'
import { renderRoutes } from '../test/render.tsx'
import AdminLayout from './AdminLayout.tsx'

function openAdmin(url: string, routes: Routes) {
  const api = fakeApi(routes)
  renderRoutes(
    <>
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<h1>Events</h1>} />
        <Route path="songs" element={<h1>Songs</h1>} />
      </Route>
      <Route path="/login" element={<h1>Login</h1>} />
    </>,
    url,
  )
  return { api, user: userEvent.setup() }
}
const expectLocation = (path: string) =>
  waitFor(() => expect(screen.getByRole('status', { name: 'Current location' }).textContent).toBe(path))

const loggedIn = { 'GET /api/auth/me': { admin: true } }

describe('AdminLayout', () => {
  it('shows the page inside the sidebar when logged in, marking the current section', async () => {
    openAdmin('/admin/songs', loggedIn)

    expect(await screen.findByRole('heading', { name: 'Songs' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(nav).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Songs' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Events' })).not.toHaveAttribute('aria-current')
  })

  it('sends a logged-out visitor to the login page', async () => {
    openAdmin('/admin/songs', { 'GET /api/auth/me': () => apiError(401, 'Not logged in') })

    expect(await screen.findByRole('heading', { name: 'Login' })).toBeInTheDocument()
    await expectLocation('/login')
  })

  it('says when the server cannot be reached', async () => {
    openAdmin('/admin', { 'GET /api/auth/me': () => apiError(502, 'Bad gateway') })

    expect(await screen.findByText("Can't reach the server: Bad gateway")).toBeInTheDocument()
  })

  it('logs out and goes to the login page', async () => {
    const { api, user } = openAdmin('/admin', { ...loggedIn, 'POST /api/auth/logout': () => undefined })

    await user.click(await screen.findByRole('button', { name: 'Log out' }))

    await expectLocation('/login')
    expect(api.callsTo('POST /api/auth/logout')).toHaveLength(1)
  })

  it('expands the sidebar and remembers it', async () => {
    const { user } = openAdmin('/admin', loggedIn)

    await user.click(await screen.findByRole('button', { name: 'Expand sidebar' }))

    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Music Ministry')).toBeInTheDocument()
    expect(localStorage.getItem('sidebar-expanded')).toBe('1')
  })
})
