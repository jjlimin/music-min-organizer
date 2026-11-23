import { useState, type ReactNode } from 'react'
import Modal from './Modal.tsx'

type Props = {
  title: string
  children: ReactNode
  confirmLabel: string
  /** Red confirm button, for deleting or other changes that can't be undone. */
  danger?: boolean
  /** May be async; the dialog shows progress and keeps itself open with the error if it throws. */
  onConfirm: () => unknown | Promise<unknown>
  onCancel: () => void
}

/** In-app replacement for the browser's confirm popup. */
export default function ConfirmDialog({ title, children, confirmLabel, danger = false, onConfirm, onCancel }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleConfirm() {
    setBusy(true)
    setError('')
    try {
      await onConfirm()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setBusy(false)
    }
  }

  return (
    <Modal
      title={title}
      size="small"
      onClose={onCancel}
      footer={
        <>
          <button type="button" onClick={onCancel} autoFocus>Cancel</button>
          <button type="button" className={danger ? 'danger solid' : 'primary'} disabled={busy} onClick={handleConfirm}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </>
      }
    >
      {children}
      {error && <p className="error">{error}</p>}
    </Modal>
  )
}
