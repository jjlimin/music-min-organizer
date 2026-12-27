import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { apiError, fakeApi, type Routes } from '../test/fakeApi.ts'
import { makeEvent, makeItem, makeSong } from '../test/fixtures.ts'
import { renderWithProviders } from '../test/render.tsx'
import PrintLyricsPage from './PrintLyricsPage.tsx'

const grace = makeSong({ id: 1, title: 'Amazing Grace', lyrics: 'Amazing grace\nhow sweet the sound\n\nI once was lost' })
const silent = makeSong({ id: 2, title: 'Silent Song', lyrics: '' })

const event = makeEvent({
  id: 3,
  name: 'Sunday Mass',
  time: '10:00',
  location: 'Main hall',
  lineup: [
    makeItem(10, grace, { label: 'Entrance' }),
    makeItem(11, silent),
    makeItem(12, grace, { label: 'Recessional' }), // the same song twice
  ],
})

function openPage(routes: Routes = {}) {
  fakeApi({ 'GET /api/admin/events/3': event, ...routes })
  renderWithProviders(<PrintLyricsPage />, { route: '/admin/events/:id/print', url: '/admin/events/3/print' })
  return userEvent.setup()
}

const sheet = () => screen.getByTestId('print-sheet')

describe('PrintLyricsPage', () => {
  it('starts with the running order, labels included', async () => {
    openPage()

    expect(await screen.findByRole('heading', { level: 1, name: 'Sunday Mass' })).toBeInTheDocument()
    expect(sheet()).toHaveTextContent('10:00 · Main hall')
    const order = within(sheet()).getAllByRole('listitem').map((li) => li.textContent?.trim())
    expect(order).toEqual(['Entrance: Amazing Grace', 'Silent Song', 'Recessional: Amazing Grace'])
  })

  it('prints each song’s stanzas once; a repeat points back and a song without lyrics says so', async () => {
    openPage()

    const songs = await screen.findAllByTestId('print-song')
    expect(songs).toHaveLength(3)
    expect(within(songs[0]).getByRole('heading')).toHaveTextContent('Entrance — Amazing Grace')
    expect(songs[0].querySelectorAll('.stanza')).toHaveLength(2)
    expect(songs[1]).toHaveTextContent('(no lyrics)')
    expect(songs[2]).toHaveTextContent('(lyrics above)')
    expect(songs[2]).not.toHaveTextContent('I once was lost')
  })

  it('lays out 2 columns at 10.5 pt by default', async () => {
    openPage()
    await screen.findByTestId('print-sheet')

    expect(screen.getByRole('combobox', { name: 'Columns' })).toHaveValue('2')
    expect(screen.getByRole('combobox', { name: 'Font size' })).toHaveValue('10.5')
    expect(sheet().style.getPropertyValue('--cols')).toBe('2')
    expect(sheet().style.getPropertyValue('--font')).toBe('10.5pt')
  })

  it('applies and remembers the chosen columns and font size', async () => {
    const user = openPage()
    await screen.findByTestId('print-sheet')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Columns' }), '3')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Font size' }), '12 pt')

    expect(sheet().style.getPropertyValue('--cols')).toBe('3')
    expect(sheet().style.getPropertyValue('--font')).toBe('12pt')
    expect(localStorage.getItem('print.cols')).toBe('3')
    expect(localStorage.getItem('print.size')).toBe('12')
  })

  it('opens with the remembered choices, and ignores a stored value it does not offer', async () => {
    localStorage.setItem('print.cols', '1')
    localStorage.setItem('print.size', '99')
    openPage()
    await screen.findByTestId('print-sheet')

    expect(screen.getByRole('combobox', { name: 'Columns' })).toHaveValue('1')
    expect(screen.getByRole('combobox', { name: 'Font size' })).toHaveValue('10.5')
  })

  it('opens the browser’s print dialog', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    const user = openPage()

    await user.click(await screen.findByRole('button', { name: 'Print…' }))

    expect(print).toHaveBeenCalledOnce()
  })

  it('shows the error when the event cannot be loaded', async () => {
    openPage({ 'GET /api/admin/events/3': () => apiError(404, 'Event not found') })

    expect(await screen.findByText('Event not found')).toBeInTheDocument()
  })
})
