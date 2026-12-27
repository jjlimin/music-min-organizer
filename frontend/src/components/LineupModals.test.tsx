import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { apiError, fakeApi, type FakeRequest, type Routes } from '../test/fakeApi.ts'
import { makeEvent, makeItem, makeSong } from '../test/fixtures.ts'
import { renderWithProviders } from '../test/render.tsx'
import type { LineupItemInput } from '../types.ts'
import { AddSongModal, LineupItemModal } from './LineupModals.tsx'

const grace = makeSong({ id: 1, title: 'Amazing Grace', youtube_url: 'https://youtu.be/grace' })
const oceans = makeSong({ id: 2, title: 'Oceans' })
const holy = makeSong({ id: 3, title: 'Holy Holy Holy' })

const event = makeEvent({
  id: 3,
  lineup: [
    makeItem(10, grace, { label: 'Entrance', note: 'Skip verse 3' }),
    makeItem(11, oceans),
  ],
})

const LINEUP = 'PUT /api/admin/events/3/lineup'

/** The library the modals load, plus a lineup save that answers with the saved event. */
function fakeServer(extra: Routes = {}) {
  return fakeApi({
    'GET /api/admin/songs': [grace, oceans, holy],
    'GET /api/admin/suggestions': { event_types: [], labels: ['Entrance', 'Communion'] },
    [LINEUP]: () => event,
    ...extra,
  })
}

const row = (song_id: number, extra: Partial<LineupItemInput> = {}): LineupItemInput => ({
  song_id, label: null, youtube_url_override: null, note: null, ...extra,
})
// The two rows already in the event, as the lineup PUT sends them back.
const existingRows = [row(1, { label: 'Entrance', note: 'Skip verse 3' }), row(2)]

describe('AddSongModal', () => {
  function open() {
    const onClose = vi.fn()
    renderWithProviders(<AddSongModal event={event} onClose={onClose} />)
    return { onClose, user: userEvent.setup() }
  }

  it('adds a library song with its optional details to the end of the lineup', async () => {
    const api = fakeServer()
    const { onClose, user } = open()

    await screen.findByRole('option', { name: 'Holy Holy Holy' }) // library loaded
    await user.keyboard('holy{Enter}')

    expect(screen.getByText('Holy Holy Holy')).toBeInTheDocument()
    await user.type(screen.getByRole('combobox', { name: 'Label' }), 'Communion')
    await user.type(screen.getByRole('textbox', { name: 'Note' }), 'Key of D')
    await user.click(screen.getByRole('button', { name: 'Add to lineup' }))

    await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce())
    expect(api.callsTo(LINEUP)[0].body).toEqual([...existingRows, row(3, { label: 'Communion', note: 'Key of D' })])
  })

  it('shows the song’s own YouTube link as the default', async () => {
    fakeServer()
    const { user } = open()

    await screen.findByRole('option', { name: 'Amazing Grace' })
    await user.keyboard('amazing{Enter}')

    expect(screen.getByRole('textbox', { name: 'YouTube link' })).toHaveAttribute(
      'placeholder', 'Default: https://youtu.be/grace',
    )
  })

  it('creates a new song first, then adds it', async () => {
    const api = fakeServer({ 'POST /api/admin/songs': ({ body }: FakeRequest) => makeSong({ id: 9, ...(body as object) }) })
    const { onClose, user } = open()

    await screen.findByRole('option', { name: 'Oceans' })
    await user.keyboard('Way Maker{Enter}')
    // The title of a new song can still be corrected before adding it.
    const title = screen.getByRole('textbox', { name: /^Song title/ })
    await user.clear(title)
    await user.type(title, 'Way Maker (Live)')
    await user.click(screen.getByRole('button', { name: 'Add to lineup' }))

    await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce())
    expect(api.callsTo('POST /api/admin/songs')[0].body).toEqual({ title: 'Way Maker (Live)' })
    expect(api.callsTo(LINEUP)[0].body).toEqual([...existingRows, row(9)])
  })

  it('uses the library song instead of a duplicate when the new title already exists', async () => {
    const api = fakeServer()
    const { onClose, user } = open()

    await screen.findByRole('option', { name: 'Oceans' })
    await user.keyboard('Ocean{ArrowDown}{Enter}') // picks "Add “Ocean” as new song"
    await user.type(screen.getByRole('textbox', { name: /^Song title/ }), 'S')
    await user.click(screen.getByRole('button', { name: 'Add to lineup' }))

    await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce())
    expect(api.callsTo('POST /api/admin/songs')).toHaveLength(0)
    expect(api.callsTo(LINEUP)[0].body).toEqual([...existingRows, row(2)])
  })

  it('asks for a title when the new song’s title was cleared', async () => {
    const api = fakeServer()
    const { onClose, user } = open()

    await screen.findByRole('option', { name: 'Oceans' })
    await user.keyboard('Way Maker{Enter}')
    await user.clear(screen.getByRole('textbox', { name: /^Song title/ }))
    await user.click(screen.getByRole('button', { name: 'Add to lineup' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Give the song a title.')
    expect(onClose).not.toHaveBeenCalled()
    expect(api.callsTo(LINEUP)).toHaveLength(0)
  })

  it('keeps the new song when saving the lineup fails, so a retry does not create it twice', async () => {
    let lineupAttempts = 0
    const api = fakeServer({
      'POST /api/admin/songs': ({ body }: FakeRequest) => makeSong({ id: 9, ...(body as object) }),
      [LINEUP]: () => (++lineupAttempts === 1 ? apiError(500, 'Database is busy') : event),
    })
    const { onClose, user } = open()

    await screen.findByRole('option', { name: 'Oceans' })
    await user.keyboard('Way Maker{Enter}')
    await user.click(screen.getByRole('button', { name: 'Add to lineup' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Database is busy')
    expect(onClose).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Add to lineup' }))

    await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce())
    expect(api.callsTo('POST /api/admin/songs')).toHaveLength(1)
    expect(api.callsTo(LINEUP)[1].body).toEqual([...existingRows, row(9)])
  })

  it('goes back to the search with Change song', async () => {
    fakeServer()
    const { user } = open()

    await screen.findByRole('option', { name: 'Oceans' })
    await user.keyboard('oceans{Enter}')
    await user.click(screen.getByRole('button', { name: 'Change song' }))

    expect(screen.getByRole('combobox', { name: 'Search songs' })).toBeInTheDocument()
  })
})

describe('LineupItemModal', () => {
  function open(index = 0) {
    const onClose = vi.fn()
    renderWithProviders(<LineupItemModal event={event} index={index} onClose={onClose} />)
    return { onClose, user: userEvent.setup() }
  }

  it('shows the row’s song and details, numbered by position', () => {
    fakeServer()
    open(0)

    expect(screen.getByRole('dialog', { name: 'Edit song 1' })).toBeInTheDocument()
    expect(screen.getByText('Amazing Grace')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Label' })).toHaveValue('Entrance')
    expect(screen.getByRole('textbox', { name: 'Note' })).toHaveValue('Skip verse 3')
  })

  it('saves changed details on that row only', async () => {
    const api = fakeServer()
    const { onClose, user } = open(1)

    await user.type(screen.getByRole('textbox', { name: 'YouTube link' }), 'https://youtu.be/live')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce())
    expect(api.callsTo(LINEUP)[0].body).toEqual([existingRows[0], row(2, { youtube_url_override: 'https://youtu.be/live' })])
  })

  it('clearing a detail saves it as null, not an empty string', async () => {
    const api = fakeServer()
    const { onClose, user } = open(0)

    await user.clear(screen.getByRole('textbox', { name: 'Note' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce())
    expect(api.callsTo(LINEUP)[0].body).toEqual([row(1, { label: 'Entrance' }), row(2)])
  })

  it('swaps the song and keeps the row’s details', async () => {
    const api = fakeServer()
    const { onClose, user } = open(0)

    await user.click(screen.getByRole('button', { name: 'Change song' }))
    await screen.findByRole('option', { name: 'Holy Holy Holy' })
    await user.keyboard('holy{Enter}')

    expect(screen.getByText('Holy Holy Holy')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce())
    expect(api.callsTo(LINEUP)[0].body).toEqual([row(3, { label: 'Entrance', note: 'Skip verse 3' }), row(2)])
  })

  it('Back leaves the search without changing the song', async () => {
    fakeServer()
    const { user } = open(0)

    await user.click(screen.getByRole('button', { name: 'Change song' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))

    expect(screen.getByText('Amazing Grace')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Search songs' })).not.toBeInTheDocument()
  })

  it('removes the row after confirming, and the song stays in the library', async () => {
    const api = fakeServer()
    const { onClose, user } = open(0)

    await user.click(screen.getByRole('button', { name: 'Remove from lineup' }))
    const dialog = screen.getByRole('dialog', { name: 'Remove "Amazing Grace" from this lineup?' })
    expect(dialog).toHaveTextContent('The song stays in the library.')
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }))

    await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce())
    expect(api.callsTo(LINEUP)[0].body).toEqual([row(2)])
    expect(api.calls.some((c) => c.method === 'DELETE')).toBe(false)
  })
})
