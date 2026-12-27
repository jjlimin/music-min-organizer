import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import CopyButton from './CopyButton.tsx'

const LINK = 'http://192.168.1.20:5173/team/abc123'

describe('CopyButton', () => {
  it('copies the text and confirms it', async () => {
    const user = userEvent.setup() // also installs a fake clipboard we can read back
    render(<CopyButton text={LINK} />)

    await user.click(screen.getByRole('button', { name: 'Copy' }))

    expect(screen.getByRole('button', { name: 'Copied ✓' })).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe(LINK)
  })

  it('shows the link to copy by hand when the browser blocks the clipboard', async () => {
    const user = userEvent.setup()
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new DOMException('Blocked', 'NotAllowedError'))
    render(<CopyButton text={LINK} />)

    await user.click(screen.getByRole('button', { name: 'Copy' }))

    expect(screen.getByRole('dialog', { name: 'Copy this link' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Team link' })).toHaveValue(LINK)

    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
