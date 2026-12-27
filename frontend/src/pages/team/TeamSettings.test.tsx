import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { openTeam } from '../../test/teamApp.tsx'

describe('TeamSettings', () => {
  it('shows the team link to pass on, without a way to change it', async () => {
    openTeam('/t/tok123/settings')

    expect(await screen.findByTestId('team-link')).toHaveTextContent(`${window.location.origin}/t/tok123`)
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /new link/ })).not.toBeInTheDocument()
  })
})
