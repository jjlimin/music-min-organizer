import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { apiError } from '../../test/fakeApi.ts'
import { makeSong } from '../../test/fixtures.ts'
import { openTeam, TEAM_API } from '../../test/teamApp.tsx'

const grace = makeSong({ id: 1, title: 'Amazing Grace', author: 'John Newton', lyrics: 'Amazing grace', youtube_url: 'https://youtu.be/grace' })
const oceans = makeSong({ id: 2, title: 'Oceans', chord_file: { name: 'oceans.pdf', mime: 'application/pdf' } })
const graceAlone = makeSong({ id: 3, title: 'Grace Alone' })
const SONGS = `GET ${TEAM_API}/songs`
const titles = () => screen.getByTestId('team-songs').querySelectorAll('strong')

describe('TeamSongs', () => {
  it('lists the library alphabetically, each song opening its team page', async () => {
    openTeam('/t/tok123/songs', { [SONGS]: [oceans, grace, graceAlone] })

    expect(await screen.findByRole('link', { name: /Amazing Grace/ })).toHaveAttribute('href', '/t/tok123/songs/1')
    expect(Array.from(titles(), (t) => t.textContent)).toEqual(['Amazing Grace', 'Grace Alone', 'Oceans'])
  })

  it('searches the list as the user types, best match first', async () => {
    const { user } = openTeam('/t/tok123/songs', { [SONGS]: [oceans, grace, graceAlone] })
    await screen.findByRole('link', { name: /Oceans/ })

    await user.type(screen.getByRole('searchbox', { name: 'Search songs' }), 'grace')

    expect(Array.from(titles(), (t) => t.textContent)).toEqual(['Grace Alone', 'Amazing Grace'])
  })

  it('says when nothing matches', async () => {
    const { user } = openTeam('/t/tok123/songs', { [SONGS]: [grace] })
    await screen.findByRole('link', { name: /Amazing Grace/ })

    await user.type(screen.getByRole('searchbox', { name: 'Search songs' }), 'zzz')

    expect(screen.getByText('No songs match.')).toBeInTheDocument()
  })

  it('says when the library is empty', async () => {
    openTeam('/t/tok123/songs', { [SONGS]: [] })

    expect(await screen.findByText('No songs yet.')).toBeInTheDocument()
  })

  it('shows the error when the songs cannot be loaded', async () => {
    openTeam('/t/tok123/songs', { [SONGS]: () => apiError(500, 'Server error') })

    expect(await screen.findByText('Server error')).toBeInTheDocument()
  })
})

describe('TeamLibrarySong', () => {
  it('shows the lyrics and the song’s default YouTube link', async () => {
    openTeam('/t/tok123/songs/1', { [`GET ${TEAM_API}/songs/1`]: grace })

    expect(await screen.findByRole('heading', { name: 'Amazing Grace' })).toBeInTheDocument()
    expect(screen.getByText('John Newton')).toBeInTheDocument()
    expect(screen.getByTestId('team-lyrics')).toHaveTextContent('Amazing grace')
    expect(screen.getByTestId('video-link')).toHaveAttribute('href', 'https://youtu.be/grace')
  })

  it('shows a PDF chord sheet with a link to open it', async () => {
    const { user } = openTeam('/t/tok123/songs/2', { [`GET ${TEAM_API}/songs/2`]: oceans })

    await user.click(await screen.findByRole('tab', { name: 'Chords' }))

    expect(screen.getByRole('link', { name: 'Open PDF: oceans.pdf' })).toHaveAttribute('href', `${TEAM_API}/songs/2/chord-file`)
  })

  it('shows the error when the song cannot be loaded', async () => {
    openTeam('/t/tok123/songs/9', { [`GET ${TEAM_API}/songs/9`]: () => apiError(404, 'Song not found') })

    expect(await screen.findByText('Song not found')).toBeInTheDocument()
  })
})
