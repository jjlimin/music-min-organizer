import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import LoginPage from './LoginPage.tsx'

// The page talks to the backend through fetch. Here fetch is replaced with a fake, so the test
// checks only the page: what it sends and how it reacts. The real backend is covered by pytest
// and the whole stack by the Playwright e2e suite.
function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function renderLogin(from?: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[{ pathname: '/login', state: from ? { from } : null }]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/admin" element={<h1>Admin home</h1>} />
          <Route path="/admin/songs" element={<h1>Songs</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('LoginPage', () => {
  it('sends the password and goes to the admin home', async () => {
    const user = userEvent.setup()
    const fetchMock = mockFetch(200, { ok: true })
    renderLogin()

    await user.type(screen.getByLabelText('Password'), 'secret')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('heading', { name: 'Admin home' })).toBeInTheDocument()
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/auth/login')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ password: 'secret' })
  })

  it('returns to the admin page the user first asked for', async () => {
    const user = userEvent.setup()
    mockFetch(200, { ok: true })
    renderLogin('/admin/songs')

    await user.type(screen.getByLabelText('Password'), 'secret{Enter}')

    expect(await screen.findByRole('heading', { name: 'Songs' })).toBeInTheDocument()
  })

  it('ignores a "from" outside the admin area', async () => {
    const user = userEvent.setup()
    mockFetch(200, { ok: true })
    renderLogin('https://evil.example')

    await user.type(screen.getByLabelText('Password'), 'secret{Enter}')

    expect(await screen.findByRole('heading', { name: 'Admin home' })).toBeInTheDocument()
  })

  it('shows the server error for a wrong password and stays on the page', async () => {
    const user = userEvent.setup()
    mockFetch(401, { detail: 'Wrong password' })
    renderLogin()

    await user.type(screen.getByLabelText('Password'), 'nope{Enter}')

    expect(await screen.findByText('Wrong password')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled()
  })
})
