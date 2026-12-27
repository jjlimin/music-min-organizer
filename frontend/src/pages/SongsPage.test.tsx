import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { apiError, fakeApi, type FakeRequest } from '../test/fakeApi.ts'
import { makeSong } from '../test/fixtures.ts'
import { renderWithProviders } from '../test/render.tsx'
import SongsPage from './SongsPage.tsx'

const grace = makeSong({ id: 1, title: 'Amazing Grace', author: 'John Newton', usage_count: 2, chord_file: { name: 'g.pdf', mime: 'application/pdf' } })
const oceans = makeSong({ id: 2, title: 'Oceans', usage_count: 1 })
const holy = makeSong({ id: 3, title: 'Holy Holy Holy' })

/** The server filters by ?q= like the real API does (title contains, case ignored). */
const search = ({ query }: FakeRequest) =>
  [grace, oceans, holy].filter((s) => s.title.toLowerCase().includes((query.get('q') ?? '').toLowerCase()))

const openPage = () => renderWithProviders(<SongsPage />)
const titles = () => screen.queryAllByRole('link').filter((a) => a.querySelector('strong')).map((a) => a.querySelector('strong')!.textContent)

describe('SongsPage', () => {
  it('lists the library with chord and usage info, each song linking to its editor', async () => {
    fakeApi({ 'GET /api/admin/songs': search })
    openPage()

    const graceRow = await screen.findByRole('link', { name: /Amazing Grace/ })
    expect(graceRow).toHaveAttribute('href', '/admin/songs/1')
    expect(graceRow).toHaveTextContent('John Newton')
    expect(graceRow).toHaveTextContent('chords')
    expect(graceRow).toHaveTextContent('used in 2 events')
    expect(screen.getByRole('link', { name: /Oceans/ })).toHaveTextContent('no chords')
    expect(screen.getByRole('link', { name: /Oceans/ })).toHaveTextContent('used in 1 event')
    expect(screen.getByRole('link', { name: /Holy/ })).not.toHaveTextContent('used in')
    expect(screen.getByRole('link', { name: '+ New song' })).toHaveAttribute('href', '/admin/songs/new')
  })

  it('searches on the server as the user types', async () => {
    const user = userEvent.setup()
    const api = fakeApi({ 'GET /api/admin/songs': search })
    openPage()
    await screen.findByRole('link', { name: /Oceans/ })

    await user.type(screen.getByRole('searchbox', { name: 'Search songs' }), 'holy')

    await waitFor(() => expect(titles()).toEqual(['Holy Holy Holy']))
    expect(api.calls.at(-1)?.query.get('q')).toBe('holy')
  })

  it('tells an empty search apart from an empty library', async () => {
    const user = userEvent.setup()
    fakeApi({ 'GET /api/admin/songs': search })
    openPage()
    await screen.findByRole('link', { name: /Oceans/ })

    await user.type(screen.getByRole('searchbox', { name: 'Search songs' }), 'zzz')
    expect(await screen.findByText('No songs match.')).toBeInTheDocument()
  })

  it('invites adding the first song when the library is empty', async () => {
    fakeApi({ 'GET /api/admin/songs': [] })
    openPage()

    expect(await screen.findByText('No songs yet. Add your first one.')).toBeInTheDocument()
  })

  it('shows the error when the songs cannot be loaded', async () => {
    fakeApi({ 'GET /api/admin/songs': () => apiError(500, 'Server error') })
    openPage()

    expect(await screen.findByText('Server error')).toBeInTheDocument()
  })
})
