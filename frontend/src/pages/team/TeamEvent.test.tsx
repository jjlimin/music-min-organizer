import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { apiError } from '../../test/fakeApi.ts'
import { makeEvent, makeItem, makeSong } from '../../test/fixtures.ts'
import { openTeam, TEAM_API } from '../../test/teamApp.tsx'

const grace = makeSong({ id: 1, title: 'Amazing Grace', author: 'John Newton', lyrics: 'Amazing grace\n\nI once was lost', chord_file: { name: 'grace.png', mime: 'image/png' } })
const oceans = makeSong({ id: 2, title: 'Oceans', lyrics: 'You call me out' })
const holy = makeSong({ id: 3, title: 'Holy Holy Holy' })

const event = makeEvent({
  id: 5,
  name: 'Sunday Mass',
  lineup: [
    makeItem(10, grace, { label: 'Entrance' }),
    makeItem(11, oceans, { note: 'Key of D', label: 'Offertory', video_url: 'https://youtu.be/live' }),
    makeItem(12, holy),
  ],
})
const EVENT = `GET ${TEAM_API}/events/5`
const expectLocation = (path: string) =>
  waitFor(() => expect(screen.getByRole('status', { name: 'Current location' }).textContent).toBe(path))

describe('TeamEvent', () => {
  it('shows the lineup read-only, each song opening the team song view', async () => {
    openTeam('/t/tok123/events/5', { [EVENT]: event })

    const lineup = await screen.findByTestId('team-lineup')
    const rows = within(lineup).getAllByRole('link')
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveAttribute('href', '/t/tok123/events/5/items/10')
    // Nothing that changes data: no edit buttons, no drag handles, no exports.
    expect(screen.queryByRole('button', { name: /Edit/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Drag to reorder/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Download PowerPoint/)).not.toBeInTheDocument()
  })

  it('offers the chord packet from the team address', async () => {
    const clicked: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this.getAttribute('href') ?? '')
    })
    const { user } = openTeam('/t/tok123/events/5', {
      [EVENT]: event,
      [`GET ${TEAM_API}/events/5/chords/check`]: { included: [{ position: 1, label: null, title: 'Amazing Grace' }], missing: [] },
    })

    await user.click(await screen.findByRole('button', { name: /Download chord packet/ }))

    await waitFor(() => expect(clicked).toEqual([`${TEAM_API}/events/5/chords.pdf`]))
  })

  it('hides the chord packet for an empty lineup', async () => {
    openTeam('/t/tok123/events/5', { [EVENT]: { ...event, lineup: [] } })

    expect(await screen.findByText('No songs yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Download chord packet/ })).not.toBeInTheDocument()
  })

  it('shows the error when the event cannot be loaded', async () => {
    openTeam('/t/tok123/events/5', { [EVENT]: () => apiError(404, 'Event not found') })

    expect(await screen.findByText('Event not found')).toBeInTheDocument()
  })
})

describe('TeamSong', () => {
  it('shows where the song sits in the lineup, its note and its lyrics', async () => {
    openTeam('/t/tok123/events/5/items/11', { [EVENT]: event })

    expect(await screen.findByRole('heading', { name: 'Oceans' })).toBeInTheDocument()
    expect(screen.getByText('Sunday Mass · 2 of 3 · Offertory')).toBeInTheDocument()
    expect(screen.getByText('Note: Key of D')).toBeInTheDocument()
    expect(screen.getByTestId('team-lyrics')).toHaveTextContent('You call me out')
    // The event's own video for this song, not the song's default.
    expect(screen.getByTestId('video-link')).toHaveAttribute('href', 'https://youtu.be/live')
  })

  it('steps to the previous and next song', async () => {
    const { user } = openTeam('/t/tok123/events/5/items/11', { [EVENT]: event })

    expect(await screen.findByRole('link', { name: '← Amazing Grace' })).toHaveAttribute('href', '/t/tok123/events/5/items/10')
    await user.click(screen.getByRole('link', { name: 'Holy Holy Holy →' }))

    expect(await screen.findByRole('heading', { name: 'Holy Holy Holy' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /→/ })).not.toBeInTheDocument() // last song
  })

  it('stays on the chords tab while stepping through the songs', async () => {
    const { user } = openTeam('/t/tok123/events/5/items/10', { [EVENT]: event })

    await user.click(await screen.findByRole('tab', { name: 'Chords' }))
    expect(screen.getByRole('tab', { name: 'Chords' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('img', { name: 'Chord sheet: grace.png' })).toHaveAttribute('src', `${TEAM_API}/songs/1/chord-file`)
    await expectLocation('/t/tok123/events/5/items/10?view=chords')

    await user.click(screen.getByRole('link', { name: 'Oceans →' }))

    await expectLocation('/t/tok123/events/5/items/11?view=chords')
    expect(screen.getByText('No chord sheet for this song yet.')).toBeInTheDocument()
  })

  it('says so when a song has no lyrics', async () => {
    openTeam('/t/tok123/events/5/items/12', { [EVENT]: event })

    expect(await screen.findByText('No lyrics for this song yet.')).toBeInTheDocument()
    expect(screen.queryByTestId('video-link')).not.toBeInTheDocument()
  })

  it('explains when the song was taken out of the lineup meanwhile', async () => {
    openTeam('/t/tok123/events/5/items/99', { [EVENT]: event })

    expect(await screen.findByText('This song is no longer in the lineup.')).toBeInTheDocument()
  })
})
