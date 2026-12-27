import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiError, fakeApi, type FakeRequest, type Routes } from '../test/fakeApi.ts'
import { makeEvent, makeItem, makeSong } from '../test/fixtures.ts'
import { renderWithProviders } from '../test/render.tsx'
import type { EventDetail, EventInput, LineupItemInput } from '../types.ts'
import EventPage from './EventPage.tsx'

const grace = makeSong({ id: 1, title: 'Amazing Grace', author: 'John Newton', lyrics: 'Amazing grace\n\nI once was lost', chord_file: { name: 'g.pdf', mime: 'application/pdf' } })
const oceans = makeSong({ id: 2, title: 'Oceans', lyrics: 'You call me out' })
const holy = makeSong({ id: 3, title: 'Holy Holy Holy' })

const event = makeEvent({
  id: 3,
  name: 'Sunday Mass',
  status: 'draft',
  notes: 'Call time 8:15',
  playlist_url: 'https://youtube.com/playlist?list=abc',
  lineup: [
    makeItem(10, grace, { label: 'Entrance', note: 'Skip verse 3' }),
    makeItem(11, oceans),
    makeItem(12, holy),
  ],
})

const openPage = (routes: Routes = {}) => {
  const api = fakeApi({ 'GET /api/admin/events/3': event, ...routes })
  renderWithProviders(<EventPage />, { route: '/admin/events/:id', url: '/admin/events/3' })
  return { api, user: userEvent.setup() }
}
const expectLocation = (path: string) =>
  waitFor(() => expect(screen.getByRole('status', { name: 'Current location' }).textContent).toBe(path))
const lineupTitles = () =>
  within(screen.getByTestId('lineup')).getAllByRole('link').map((a) => a.querySelector('strong')?.textContent)

describe('EventPage', () => {
  it('shows the event details and its lineup, each row linking to the song editor', async () => {
    openPage()

    expect(await screen.findByRole('heading', { name: /Sunday Mass/ })).toHaveTextContent('draft')
    expect(screen.getByText('Call time 8:15')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Playlist on YouTube/ })).toHaveAttribute('href', event.playlist_url)
    expect(lineupTitles()).toEqual(['Amazing Grace', 'Oceans', 'Holy Holy Holy'])

    const first = screen.getByRole('link', { name: /Amazing Grace/ })
    expect(first).toHaveAttribute('href', '/admin/songs/1?event=3&item=10')
    expect(first).toHaveTextContent('Entrance')
    expect(first).toHaveTextContent('Note: Skip verse 3')
  })

  it('shows the error when the event cannot be loaded', async () => {
    openPage({ 'GET /api/admin/events/3': () => apiError(404, 'Event not found') })

    expect(await screen.findByText('Event not found')).toBeInTheDocument()
  })

  it('edits the event details and shows the saved version', async () => {
    const { api, user } = openPage({
      'GET /api/admin/suggestions': { event_types: [], labels: [] },
      'PUT /api/admin/events/3': ({ body }: FakeRequest) => ({ ...event, ...(body as EventInput), updated_at: 'later' }),
    })

    await user.click(await screen.findByRole('button', { name: 'Edit event details' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit event details' })
    const name = within(dialog).getByRole('textbox', { name: 'Name' })
    expect(name).toHaveValue('Sunday Mass')

    await user.clear(name)
    await user.type(name, 'Christmas Mass')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('heading', { name: /Christmas Mass/ })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.callsTo('PUT /api/admin/events/3')[0].body).toMatchObject({ name: 'Christmas Mass', notes: 'Call time 8:15' })
  })

  it('deletes the event after confirming, and goes back to the events list', async () => {
    const { api, user } = openPage({
      'GET /api/admin/suggestions': { event_types: [], labels: [] },
      'DELETE /api/admin/events/3': () => undefined,
    })

    await user.click(await screen.findByRole('button', { name: 'Edit event details' }))
    await user.click(screen.getByRole('button', { name: 'Delete event' }))
    const confirm = screen.getByRole('dialog', { name: 'Delete "Sunday Mass"?' })
    expect(confirm).toHaveTextContent('The songs stay in the library.')
    await user.click(within(confirm).getByRole('button', { name: 'Delete event' }))

    await expectLocation('/admin')
    expect(api.callsTo('DELETE /api/admin/events/3')).toHaveLength(1)
  })

  it('opens the add-song and edit-row dialogs', async () => {
    const { user } = openPage({ 'GET /api/admin/songs': [], 'GET /api/admin/suggestions': { event_types: [], labels: [] } })

    await user.click(await screen.findByRole('button', { name: 'Add song' }))
    expect(screen.getByRole('dialog', { name: 'Add song' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    await user.click(screen.getByRole('button', { name: 'Edit song 2' }))
    expect(screen.getByRole('dialog', { name: 'Edit song 2' })).toHaveTextContent('Oceans')
  })
})

describe('EventPage: exports', () => {
  const exportsPanel = async () => within(await screen.findByRole('complementary', { name: 'Print and export' }))

  it('links to the PowerPoint download and the print page', async () => {
    openPage()
    const panel = await exportsPanel()

    expect(panel.getByRole('link', { name: /Download PowerPoint/ })).toHaveAttribute('href', '/api/admin/events/3/export/slides.pptx')
    expect(panel.getByRole('link', { name: /Print lyrics/ })).toHaveAttribute('href', '/admin/events/3/print')
  })

  it('disables every export while the lineup is empty', async () => {
    openPage({ 'GET /api/admin/events/3': { ...event, lineup: [] } })
    const panel = await exportsPanel()

    expect(screen.getByText('No songs yet.')).toBeInTheDocument()
    expect(panel.getByText('Add songs to the lineup first.')).toBeInTheDocument()
    for (const name of [/Download PowerPoint/, /Print lyrics/, /Download chord packet/, /Preview slides/]) {
      expect(panel.getByRole('button', { name })).toBeDisabled()
    }
  })

  it('previews every slide: a title slide per song, then its lyrics', async () => {
    const { user } = openPage()
    const panel = await exportsPanel()

    await user.click(panel.getByRole('button', { name: /Preview slides/ }))

    const preview = screen.getByRole('dialog', { name: 'Slide preview' })
    // Amazing Grace: title + 2 lyric slides; Oceans: title + 1; Holy (no lyrics): title only.
    expect(within(preview).getAllByTestId('deck-slide')).toHaveLength(6)
  })

  it('also opens the exports in a dialog (the phone layout)', async () => {
    const { user } = openPage()

    await user.click(await screen.findByRole('button', { name: /Print & export/ }))

    const dialog = screen.getByRole('dialog', { name: 'Print & export' })
    expect(within(dialog).getByRole('link', { name: /Download PowerPoint/ })).toBeInTheDocument()
  })
})

describe('EventPage: chord packet', () => {
  const CHECK = 'GET /api/admin/events/3/export/chords/check'
  const entry = (position: number, title: string, label: string | null = null) => ({ position, title, label })
  let downloads: string[]

  beforeEach(() => {
    // The packet downloads through a temporary <a download> link. jsdom can't navigate, so
    // record which address it would have opened instead.
    downloads = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push(this.getAttribute('href') ?? '')
    })
  })

  const clickPacket = async (routes: Routes) => {
    const { user } = openPage(routes)
    const panel = within(await screen.findByRole('complementary', { name: 'Print and export' }))
    await user.click(panel.getByRole('button', { name: /Download chord packet/ }))
    return { user, panel }
  }

  it('downloads straight away when every song has a chord sheet', async () => {
    await clickPacket({ [CHECK]: { included: [entry(1, 'Amazing Grace')], missing: [] } })

    await waitFor(() => expect(downloads).toEqual(['/api/admin/events/3/export/chords.pdf']))
  })

  it('warns which songs will be left out, then downloads on request', async () => {
    const { user, panel } = await clickPacket({
      [CHECK]: { included: [entry(1, 'Amazing Grace')], missing: [entry(2, 'Oceans'), entry(3, 'Holy Holy Holy', 'Communion')] },
    })

    const warning = await panel.findByTestId('chord-warning')
    expect(within(warning).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['2. Oceans', '3. Communion: Holy Holy Holy'])
    expect(downloads).toEqual([])

    await user.click(within(warning).getByRole('button', { name: 'Download anyway (1 song)' }))

    expect(downloads).toEqual(['/api/admin/events/3/export/chords.pdf'])
    expect(panel.queryByTestId('chord-warning')).not.toBeInTheDocument()
  })

  it('explains when no song has a chord sheet', async () => {
    const { panel } = await clickPacket({ [CHECK]: { included: [], missing: [entry(1, 'Amazing Grace')] } })

    expect(await panel.findByText('None of the songs in this lineup has a chord sheet yet.')).toBeInTheDocument()
    expect(downloads).toEqual([])
  })
})

describe('EventPage: reorder', () => {
  const LINEUP = 'PUT /api/admin/events/3/lineup'

  beforeEach(() => {
    // dnd-kit decides where a row lands from the rows' positions on screen. jsdom has no
    // layout (every box is 0×0), so give each lineup row a 50px-tall box in list order, and
    // the list a box around all of them (rows may not be dragged outside their list).
    const box = (top: number, height: number) =>
      ({ x: 0, y: top, top, left: 0, width: 400, height, right: 400, bottom: top + height, toJSON: () => ({}) }) as DOMRect
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const row = this.closest('[data-testid="lineup-row"]')
      if (row) return box(Array.from(row.parentElement!.children).indexOf(row) * 50, 50)
      if (this.matches('[data-testid="lineup"]')) return box(0, this.children.length * 50)
      return box(0, 0)
    })
  })

  /** Keyboard drag, the accessible way to reorder: Space picks the row up, arrows move it, Space drops it. */
  async function moveFirstSongDown(user: ReturnType<typeof userEvent.setup>) {
    screen.getByRole('button', { name: 'Drag to reorder song 1: Amazing Grace' }).focus()
    await user.keyboard(' ')
    await user.keyboard('{ArrowDown}')
    await user.keyboard(' ')
  }

  it('moves a song by keyboard, shows the new order at once and saves it', async () => {
    let saved: (body: LineupItemInput[]) => void = () => {}
    const pending = new Promise<LineupItemInput[]>((resolve) => { saved = resolve })
    const { user } = openPage({
      [LINEUP]: ({ body }: FakeRequest) => {
        saved(body as LineupItemInput[])
        return { ...event, lineup: [event.lineup[1], event.lineup[0], event.lineup[2]] } satisfies EventDetail
      },
    })
    await screen.findByTestId('lineup')

    await moveFirstSongDown(user)

    await waitFor(() => expect(lineupTitles()).toEqual(['Oceans', 'Amazing Grace', 'Holy Holy Holy']))
    expect((await pending).map((i) => i.song_id)).toEqual([2, 1, 3])
  })

  it('puts the saved order back and explains when saving fails', async () => {
    const { user } = openPage({ [LINEUP]: () => apiError(500, 'Database is locked') })
    await screen.findByTestId('lineup')

    await moveFirstSongDown(user)

    expect(await screen.findByRole('alert')).toHaveTextContent("The new order wasn't saved: Database is locked")
    await waitFor(() => expect(lineupTitles()).toEqual(['Amazing Grace', 'Oceans', 'Holy Holy Holy']))
  })
})
