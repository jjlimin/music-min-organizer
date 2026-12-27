import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Modal from './Modal.tsx'

// A real browser sends a "cancel" event to the open <dialog> when Esc is pressed.
const pressEsc = (dialog: HTMLElement) => fireEvent(dialog, new Event('cancel', { cancelable: true }))

describe('Modal', () => {
  it('opens as a dialog named by its title', () => {
    render(<Modal title="Edit song" onClose={() => {}}><p>Body text</p></Modal>)

    const dialog = screen.getByRole('dialog', { name: 'Edit song' })
    expect(dialog).toHaveAttribute('open')
    expect(screen.getByText('Body text')).toBeInTheDocument()
  })

  it('closes on Esc', () => {
    const onClose = vi.fn()
    render(<Modal title="Edit song" onClose={onClose}>Body</Modal>)

    pressEsc(screen.getByRole('dialog'))

    expect(onClose).toHaveBeenCalledOnce()
  })

  it('closes on a backdrop click but not on a click inside', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Modal title="Edit song" onClose={onClose}><p>Body</p></Modal>)

    await user.click(screen.getByText('Body'))
    expect(onClose).not.toHaveBeenCalled()

    await user.click(screen.getByRole('dialog')) // the <dialog> itself is the backdrop
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('asks before discarding typed changes, and Keep editing keeps it open', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Modal title="Edit song" onClose={onClose} dirty>Body</Modal>)

    pressEsc(screen.getByRole('dialog', { name: 'Edit song' }))

    expect(screen.getByRole('dialog', { name: 'Discard changes?' })).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(screen.queryByRole('dialog', { name: 'Discard changes?' })).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('closes when the user confirms Discard', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Modal title="Edit song" onClose={onClose} dirty>Body</Modal>)

    pressEsc(screen.getByRole('dialog', { name: 'Edit song' }))
    await user.click(screen.getByRole('button', { name: 'Discard' }))

    expect(onClose).toHaveBeenCalledOnce()
  })

  it('submits on Enter when it is a form', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(
      <Modal title="Rename" onClose={() => {}} onSubmit={onSubmit} footer={<button>Save</button>}>
        <input aria-label="Name" />
      </Modal>,
    )

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'New name{Enter}')

    expect(onSubmit).toHaveBeenCalledOnce()
  })
})
