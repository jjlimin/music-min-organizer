import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { apiError } from '../../test/fakeApi.ts'
import { daysFromToday, makeEventSummary } from '../../test/fixtures.ts'
import { openTeam, TEAM_API } from '../../test/teamApp.tsx'

const EVENTS = `GET ${TEAM_API}/events`

describe('TeamLayout', () => {
  it('explains a wrong or replaced link instead of showing the app', async () => {
    openTeam('/t/tok123', { [EVENTS]: () => apiError(404, 'Not found') })

    expect(await screen.findByRole('heading', { name: 'Link not valid' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('shows other load errors inside the app', async () => {
    openTeam('/t/tok123', { [EVENTS]: () => apiError(500, 'Server error') })

    expect(await screen.findByText("Can't load: Server error")).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
  })

  it('has view-only navigation that keeps the token, and no log out', async () => {
    openTeam('/t/tok123')

    const nav = await screen.findByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Events' })).toHaveAttribute('href', '/t/tok123')
    expect(within(nav).getByRole('link', { name: 'Songs' })).toHaveAttribute('href', '/t/tok123/songs')
    expect(within(nav).getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/t/tok123/settings')
    expect(within(nav).queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
  })
})

describe('TeamHome', () => {
  it('lists upcoming events soonest first and marks drafts, with past events folded away', async () => {
    openTeam('/t/tok123', {
      [EVENTS]: [
        makeEventSummary({ id: 1, name: 'In two weeks', date: daysFromToday(14), status: 'final' }),
        makeEventSummary({ id: 2, name: 'Tomorrow', date: daysFromToday(1), status: 'draft' }),
        makeEventSummary({ id: 3, name: 'Last week', date: daysFromToday(-7) }),
      ],
    })

    const upcoming = await screen.findByTestId('team-upcoming')
    const links = within(upcoming).getAllByRole('link')
    expect(links.map((a) => a.querySelector('strong')?.textContent)).toEqual(['Tomorrow', 'In two weeks'])
    expect(links[0]).toHaveAttribute('href', '/t/tok123/events/2')
    expect(links[0]).toHaveTextContent('draft')
    expect(links[1]).not.toHaveTextContent('draft')
    expect(screen.getByText('Past events')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Last week/ })).toBeInTheDocument()
  })

  it('says so when nothing is scheduled', async () => {
    openTeam('/t/tok123')

    expect(await screen.findByText('Nothing scheduled yet.')).toBeInTheDocument()
    expect(screen.queryByText('Past events')).not.toBeInTheDocument()
  })
})
