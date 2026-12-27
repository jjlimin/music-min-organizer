import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { apiError, fakeApi, type FakeRequest } from '../test/fakeApi.ts'
import { makeEvent, makeItem, makeSong } from '../test/fixtures.ts'
import { renderWithProviders } from '../test/render.tsx'
import type { Song, SongInput } from '../types.ts'
import SongEditPage from './SongEditPage.tsx'

const openPage = (url: string) => renderWithProviders(<SongEditPage />, { route: '/admin/songs/:id', url })
/** Waits until the router is at exactly this address. */
const expectLocation = (path: string) =>
  waitFor(() => expect(screen.getByRole('status', { name: 'Current location' }).textContent).toBe(path))
const field = (name: string) => screen.getByRole('textbox', { name: new RegExp(`^${name}`) })
const saveButton = () => screen.getByRole('button', { name: 'Save' })

/** The server echoes a saved song back with its id, like the real API. */
const echoSong = (id: number) => ({ body }: FakeRequest) => makeSong({ id, ...(body as SongInput) })

describe('SongEditPage: new song', () => {
  it('can only be saved once it has a title', async () => {
    const user = userEvent.setup()
    fakeApi({})
    openPage('/admin/songs/new')

    expect(screen.getByRole('heading', { name: 'New song' })).toBeInTheDocument()
    expect(saveButton()).toBeDisabled()

    await user.type(field('Title'), '   ')
    expect(saveButton()).toBeDisabled() // spaces only is still no title

    await user.type(field('Title'), 'Oceans')
    expect(saveButton()).toBeEnabled()
  })

  it('creates the song with empty optional fields as null, then moves to its page', async () => {
    const user = userEvent.setup()
    const api = fakeApi({ 'POST /api/admin/songs': echoSong(7) })
    openPage('/admin/songs/new')

    await user.type(field('Title'), 'Oceans')
    await user.type(field('Lyrics'), 'You call me out upon the waters')
    await user.click(saveButton())

    expect(await screen.findByText('Saved')).toBeInTheDocument()
    await expectLocation('/admin/songs/7')
    expect(api.callsTo('POST /api/admin/songs')[0].body).toEqual({
      title: 'Oceans', author: null, lyrics: 'You call me out upon the waters', youtube_url: null,
    })
  })

  it('asks to save before a chord sheet can be uploaded', () => {
    fakeApi({})
    openPage('/admin/songs/new')

    expect(screen.getByText('Save the song first, then upload its chord sheet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete song' })).not.toBeInTheDocument()
  })
})

describe('SongEditPage: existing song', () => {
  const grace = makeSong({ id: 5, title: 'Amazing Grace', author: 'John Newton', lyrics: 'Amazing grace\nhow sweet the sound' })

  it('shows an error when the song cannot be loaded', async () => {
    fakeApi({ 'GET /api/admin/songs/5': () => apiError(404, 'Song not found') })
    openPage('/admin/songs/5')

    expect(await screen.findByText('Song not found')).toBeInTheDocument()
  })

  it('loads the song into the form and saves edits', async () => {
    const user = userEvent.setup()
    const api = fakeApi({ 'GET /api/admin/songs/5': grace, 'PUT /api/admin/songs/5': echoSong(5) })
    openPage('/admin/songs/5')

    expect(await screen.findByRole('heading', { name: 'Amazing Grace' })).toBeInTheDocument()
    expect(field('Author')).toHaveValue('John Newton')

    await user.clear(field('Author'))
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()

    await user.click(saveButton())

    expect(await screen.findByText('Saved')).toBeInTheDocument()
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument()
    expect(api.callsTo('PUT /api/admin/songs/5')[0].body).toMatchObject({ title: 'Amazing Grace', author: null })
  })

  it('keeps the edits and shows the server error when saving fails', async () => {
    const user = userEvent.setup()
    fakeApi({
      'GET /api/admin/songs/5': grace,
      'PUT /api/admin/songs/5': () => apiError(409, 'A song with this title already exists'),
    })
    openPage('/admin/songs/5')

    await user.clear(await screen.findByRole('textbox', { name: /^Title/ }))
    await user.type(field('Title'), 'How Great Thou Art')
    await user.click(saveButton())

    expect(await screen.findByText('A song with this title already exists')).toBeInTheDocument()
    expect(field('Title')).toHaveValue('How Great Thou Art')
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
  })

  it('previews the lyrics as slides, and joining slides in the preview edits the lyrics', async () => {
    const user = userEvent.setup()
    fakeApi({ 'GET /api/admin/songs/5': makeSong({ id: 5, lyrics: 'Verse one\n\nChorus' }) })
    openPage('/admin/songs/5')

    expect(await screen.findAllByTestId('slide')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: 'Join slide 1 and 2' }))

    expect(screen.getAllByTestId('slide')).toHaveLength(1)
    expect(field('Lyrics')).toHaveValue('Verse one\nChorus')
  })

  it('uploads a chord sheet and shows it', async () => {
    const user = userEvent.setup()
    const withChords = makeSong({ ...grace, chord_file: { name: 'grace.png', mime: 'image/png' }, updated_at: '2026-12-02' })
    const api = fakeApi({ 'GET /api/admin/songs/5': grace, 'PUT /api/admin/songs/5/chord-file': withChords })
    openPage('/admin/songs/5')

    const file = new File(['png bytes'], 'grace.png', { type: 'image/png' })
    await user.upload(await screen.findByTestId('chord-input'), file)

    expect(await screen.findByText('Chord sheet uploaded')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Chord sheet: grace.png' })).toBeInTheDocument()
    const sent = api.callsTo('PUT /api/admin/songs/5/chord-file')[0].body as FormData
    expect(sent.get('file')).toBe(file)
  })

  it('removes the chord sheet after confirming', async () => {
    const user = userEvent.setup()
    const withChords = makeSong({ ...grace, chord_file: { name: 'grace.pdf', mime: 'application/pdf' } })
    const api = fakeApi({ 'GET /api/admin/songs/5': withChords, 'DELETE /api/admin/songs/5/chord-file': grace })
    openPage('/admin/songs/5')

    await user.click(await screen.findByRole('button', { name: 'Remove' }))
    const dialog = screen.getByRole('dialog', { name: 'Remove this chord sheet?' })
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }))

    expect(await screen.findByRole('button', { name: 'Upload PDF or image…' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.callsTo('DELETE /api/admin/songs/5/chord-file')).toHaveLength(1)
  })

  it('warns how many lineups lose the song, then deletes it and returns to the library', async () => {
    const user = userEvent.setup()
    const api = fakeApi({ 'GET /api/admin/songs/5': { ...grace, usage_count: 2 }, 'DELETE /api/admin/songs/5': () => undefined })
    openPage('/admin/songs/5')

    await user.click(await screen.findByRole('button', { name: 'Delete song' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete "Amazing Grace"?' })
    expect(dialog).toHaveTextContent('and from the lineup of 2 events')

    await user.click(within(dialog).getByRole('button', { name: 'Delete song' }))

    await expectLocation('/admin/songs')
    expect(api.callsTo('DELETE /api/admin/songs/5')).toHaveLength(1)
  })
})

describe('SongEditPage: opened from an event lineup', () => {
  const grace: Song = makeSong({ id: 5, title: 'Amazing Grace' })
  const other = makeSong({ id: 6, title: 'Oceans' })
  const event = makeEvent({
    id: 3,
    name: 'Sunday Mass',
    lineup: [makeItem(10, grace, { label: 'Entrance' }), makeItem(11, other)],
  })

  it('edits the song label for that event and saves both, then returns to the event', async () => {
    const user = userEvent.setup()
    const api = fakeApi({
      'GET /api/admin/songs/5': grace,
      'GET /api/admin/events/3': event,
      'GET /api/admin/suggestions': { event_types: [], labels: ['Entrance', 'Offertory'] },
      'PUT /api/admin/songs/5': echoSong(5),
      'PUT /api/admin/events/3/lineup': event,
    })
    openPage('/admin/songs/5?event=3&item=10')

    const label = await screen.findByRole('combobox', { name: 'Label in Sunday Mass' })
    expect(label).toHaveValue('Entrance')

    await user.clear(label)
    await user.type(label, 'Offertory')
    await user.click(saveButton())

    await expectLocation('/admin/events/3')
    expect(api.callsTo('PUT /api/admin/songs/5')).toHaveLength(1)
    // Only the edited row changes; the other row is sent back as it was.
    expect(api.callsTo('PUT /api/admin/events/3/lineup')[0].body).toEqual([
      { song_id: 5, label: 'Offertory', youtube_url_override: null, note: null },
      { song_id: 6, label: null, youtube_url_override: null, note: null },
    ])
  })

  it('does not rewrite the lineup when only the song changed', async () => {
    const user = userEvent.setup()
    const api = fakeApi({
      'GET /api/admin/songs/5': grace,
      'GET /api/admin/events/3': event,
      'GET /api/admin/suggestions': { event_types: [], labels: [] },
      'PUT /api/admin/songs/5': echoSong(5),
    })
    openPage('/admin/songs/5?event=3&item=10')

    await screen.findByRole('combobox', { name: 'Label in Sunday Mass' })
    await user.type(field('Author'), 'John Newton')
    await user.click(saveButton())

    await expectLocation('/admin/events/3')
    expect(api.callsTo('PUT /api/admin/events/3/lineup')).toHaveLength(0)
  })
})
