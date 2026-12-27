import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import ConfirmDialog from './ConfirmDialog.tsx'

function renderDialog(onConfirm: () => unknown, onCancel = vi.fn()) {
  render(
    <ConfirmDialog title="Delete song?" confirmLabel="Delete" danger onConfirm={onConfirm} onCancel={onCancel}>
      <p>This can't be undone.</p>
    </ConfirmDialog>,
  )
  return { onCancel }
}

describe('ConfirmDialog', () => {
  it('runs onConfirm when the confirm button is clicked', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    renderDialog(onConfirm)

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('runs onCancel from the Cancel button', async () => {
    const user = userEvent.setup()
    const { onCancel } = renderDialog(vi.fn())

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onCancel).toHaveBeenCalledOnce()
  })

  it('shows progress and blocks a second click while onConfirm is running', async () => {
    const user = userEvent.setup()
    let finish!: () => void
    const onConfirm = vi.fn(() => new Promise<void>((resolve) => { finish = resolve }))
    renderDialog(onConfirm)

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    const busyButton = screen.getByRole('button', { name: 'Working…' })
    expect(busyButton).toBeDisabled()
    await user.click(busyButton)
    expect(onConfirm).toHaveBeenCalledOnce()
    finish()
  })

  it('stays open with the error message when onConfirm fails', async () => {
    const user = userEvent.setup()
    renderDialog(() => Promise.reject(new Error('Song is used in an event')))

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('Song is used in an event')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled() // can try again
  })
})
