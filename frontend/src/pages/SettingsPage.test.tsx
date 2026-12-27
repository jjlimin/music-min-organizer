import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { apiError, fakeApi, type Routes } from '../test/fakeApi.ts'
import { setPageUrl } from '../test/location.ts'
import { renderWithProviders } from '../test/render.tsx'
import SettingsPage from './SettingsPage.tsx'

const LINK = 'GET /api/admin/team-link'

function openPage(routes: Routes) {
  const api = fakeApi(routes)
  renderWithProviders(<SettingsPage />)
  return { api, user: userEvent.setup() }
}

afterEach(() => setPageUrl('http://localhost:3000/'))

describe('SettingsPage', () => {
  it('shows the team link with copy and open buttons', async () => {
    setPageUrl('https://music.example.org/admin/settings')
    openPage({ [LINK]: { token: 'tok123', lan_addresses: [] } })

    expect(await screen.findByTestId('team-link')).toHaveTextContent('https://music.example.org/t/tok123')
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open' })).toHaveAttribute('href', '/t/tok123')
    // On a real domain the link already works on phones, so there is no Wi-Fi hint.
    expect(screen.queryByText(/For phones on the same Wi-Fi/)).not.toBeInTheDocument()
  })

  it('on localhost, lists the computer’s Wi-Fi addresses for phones', async () => {
    setPageUrl('http://localhost:5173/admin/settings')
    openPage({ [LINK]: { token: 'tok123', lan_addresses: ['192.168.1.20', '10.0.0.5'] } })

    await screen.findByTestId('team-link')
    expect(screen.getByText('http://192.168.1.20:5173/t/tok123')).toBeInTheDocument()
    expect(screen.getByText('http://10.0.0.5:5173/t/tok123')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Copy' })).toHaveLength(3)
  })

  it('on localhost without known addresses, explains how to find one', async () => {
    setPageUrl('http://127.0.0.1:8000/admin/settings')
    openPage({ [LINK]: { token: 'tok123', lan_addresses: [] } })

    const hint = (await screen.findByText(/For phones on the same Wi-Fi/)).closest('p')
    expect(hint).toHaveTextContent('ipconfig')
    expect(hint).toHaveTextContent('http://192.168.1.20:8000/t/tok123')
    expect(screen.getByText('LAN_ADDRESSES')).toBeInTheDocument()
  })

  it('makes a new link after confirming, and shows it', async () => {
    const { api, user } = openPage({
      [LINK]: { token: 'old', lan_addresses: [] },
      'POST /api/admin/team-link/regenerate': { token: 'new', lan_addresses: [] },
    })

    await user.click(await screen.findByRole('button', { name: 'Make a new link…' }))
    const dialog = screen.getByRole('dialog', { name: 'Make a new team link?' })
    expect(dialog).toHaveTextContent('The old link will stop working')
    await user.click(within(dialog).getByRole('button', { name: 'Make new link' }))

    expect(await screen.findByTestId('team-link')).toHaveTextContent('/t/new')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.callsTo('POST /api/admin/team-link/regenerate')).toHaveLength(1)
  })

  it('shows the error when the link cannot be loaded', async () => {
    openPage({ [LINK]: () => apiError(500, 'Server error') })

    expect(await screen.findByText('Server error')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Make a new link…' })).not.toBeInTheDocument()
  })
})
