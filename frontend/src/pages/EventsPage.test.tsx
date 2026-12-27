import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { apiError, fakeApi, type FakeRequest } from '../test/fakeApi.ts'
import { daysFromToday, makeEvent, makeEventSummary } from '../test/fixtures.ts'
import { renderWithProviders } from '../test/render.tsx'
import type { EventInput } from '../types.ts'
import EventsPage from './EventsPage.tsx'

const openPage = () => renderWithProviders(<EventsPage />, { route: '/admin', url: '/admin' })
const expectLocation = (path: string) =>
  waitFor(() => expect(screen.getByRole('status', { name: 'Current location' }).textContent).toBe(path))
const names = (list: HTMLElement) => within(list).queryAllByRole('link').map((a) => a.querySelector('strong')?.textContent)

const nextWeek = makeEventSummary({ id: 1, name: 'Next week', date: daysFromToday(7), item_count: 1, status: 'final' })
const today = makeEventSummary({ id: 2, name: 'Today', date: daysFromToday(0), location: 'Main hall' })
const lastWeek = makeEventSummary({ id: 3, name: 'Last week', date: daysFromToday(-7) })
const lastMonth = makeEventSummary({ id: 4, name: 'Last month', date: daysFromToday(-30) })

describe('EventsPage', () => {
  it('lists upcoming events soonest first, and past events most recent first', async () => {
    fakeApi({ 'GET /api/admin/events': [lastMonth, nextWeek, lastWeek, today] })
    openPage()

    const upcoming = await screen.findByTestId('upcoming')
    await waitFor(() => expect(names(upcoming)).toEqual(['Today', 'Next week']))
    expect(names(screen.getByTestId('past'))).toEqual(['Last week', 'Last month'])
    expect(screen.getByText('Past events (2)')).toBeInTheDocument()
  })

  it('shows each event’s song count, status and details', async () => {
    fakeApi({ 'GET /api/admin/events': [nextWeek, today] })
    openPage()

    const row = (await screen.findByRole('link', { name: /Next week/ }))
    expect(row).toHaveTextContent('1 song')
    expect(row).toHaveTextContent('final')
    expect(row).toHaveAttribute('href', '/admin/events/1')
    expect(screen.getByRole('link', { name: /Today/ })).toHaveTextContent('Main hall')
    expect(screen.getByRole('link', { name: /Today/ })).toHaveTextContent('0 songs')
  })

  it('says so when nothing is coming up, and hides the past section when empty', async () => {
    fakeApi({ 'GET /api/admin/events': [] })
    openPage()

    expect(await screen.findByText('No upcoming events.')).toBeInTheDocument()
    expect(screen.queryByTestId('past')).not.toBeInTheDocument()
  })

  it('shows the error when the list cannot be loaded', async () => {
    fakeApi({ 'GET /api/admin/events': () => apiError(500, 'Database is locked') })
    openPage()

    expect(await screen.findByText('Database is locked')).toBeInTheDocument()
  })
})

describe('EventsPage: new event', () => {
  const routes = (api = {}) => fakeApi({
    'GET /api/admin/events': [],
    'GET /api/admin/suggestions': { event_types: ['Mass', 'Youth night'], labels: [] },
    ...api,
  })

  it('checks the name and date before saving', async () => {
    const user = userEvent.setup()
    const api = routes()
    openPage()

    await user.click(screen.getByRole('button', { name: '+ New event' }))
    await user.click(screen.getByRole('button', { name: 'Create event' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Give the event a name.')

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Christmas Eve')
    await user.click(screen.getByRole('button', { name: 'Create event' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a date.')
    expect(api.callsTo('POST /api/admin/events')).toHaveLength(0)
  })

  it('creates the event with blank fields as null and opens its page', async () => {
    const user = userEvent.setup()
    const api = routes({
      'POST /api/admin/events': ({ body }: FakeRequest) => makeEvent({ id: 12, ...(body as EventInput) }),
    })
    openPage()

    await user.click(screen.getByRole('button', { name: '+ New event' }))
    const dialog = screen.getByRole('dialog', { name: 'New event' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), '  Christmas Eve ')
    await user.type(within(dialog).getByLabelText('Date'), '2026-12-24')
    await user.type(within(dialog).getByRole('combobox', { name: 'Type' }), 'Mass')
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Status' }), 'Final')
    await user.click(within(dialog).getByRole('button', { name: 'Create event' }))

    await expectLocation('/admin/events/12')
    expect(api.callsTo('POST /api/admin/events')[0].body).toEqual({
      name: 'Christmas Eve', event_type: 'Mass', date: '2026-12-24', time: null,
      location: null, notes: null, playlist_url: null, status: 'final',
    })
  })
})

describe('EventsPage: duplicate', () => {
  it('suggests the same name a week later, then opens the copy', async () => {
    const user = userEvent.setup()
    const source = makeEventSummary({ id: 1, name: 'Sunday Mass', date: '2099-03-05' })
    const api = fakeApi({
      'GET /api/admin/events': [source],
      'POST /api/admin/events/1/duplicate': ({ body }: FakeRequest) => makeEvent({ id: 20, ...(body as object) }),
    })
    openPage()

    await user.click(await screen.findByRole('button', { name: 'Duplicate Sunday Mass 2099-03-05' }))
    const dialog = screen.getByRole('dialog', { name: 'Duplicate event' })
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue('Sunday Mass')
    expect(within(dialog).getByLabelText('Date')).toHaveValue('2099-03-12')

    await user.click(within(dialog).getByRole('button', { name: 'Duplicate' }))

    await expectLocation('/admin/events/20')
    expect(api.callsTo('POST /api/admin/events/1/duplicate')[0].body).toEqual({ name: 'Sunday Mass', date: '2099-03-12' })
  })

  it('a week after the end of a month rolls into the next month', async () => {
    const user = userEvent.setup()
    fakeApi({ 'GET /api/admin/events': [makeEventSummary({ id: 1, name: 'Year end', date: '2099-12-28' })] })
    openPage()

    await user.click(await screen.findByRole('button', { name: /^Duplicate Year end/ }))

    expect(screen.getByLabelText('Date')).toHaveValue('2100-01-04')
  })

  it('cannot duplicate without a name, and shows a server error', async () => {
    const user = userEvent.setup()
    fakeApi({
      'GET /api/admin/events': [makeEventSummary({ id: 1, name: 'Sunday Mass', date: '2099-03-05' })],
      'POST /api/admin/events/1/duplicate': () => apiError(422, 'date: invalid date'),
    })
    openPage()

    await user.click(await screen.findByRole('button', { name: /^Duplicate Sunday Mass/ }))
    const name = screen.getByRole('textbox', { name: 'Name' })
    await user.clear(name)
    expect(screen.getByRole('button', { name: 'Duplicate' })).toBeDisabled()

    await user.type(name, 'Copy')
    await user.click(screen.getByRole('button', { name: 'Duplicate' }))
    expect(await screen.findByText('date: invalid date')).toBeInTheDocument()
  })
})
