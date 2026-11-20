import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { api } from '../api.ts'
import type { EventDetail } from '../types.ts'

type Props = {
  event: { id: number; name: string; date: string }
  onClose: () => void
}

/** Next week on the same weekday, as a starting suggestion for the copy's date. */
function plusSevenDays(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const next = new Date(y, m - 1, d + 7)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`
}

export default function DuplicateDialog({ event, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(event.name)
  const [date, setDate] = useState(plusSevenDays(event.date))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    // React events bubble through portals; don't let this reach a surrounding page form.
    e.stopPropagation()
    setBusy(true)
    setError('')
    try {
      const copy = await api<EventDetail>(`/api/admin/events/${event.id}/duplicate`, {
        method: 'POST',
        json: { name, date },
      })
      queryClient.invalidateQueries({ queryKey: ['events'] })
      queryClient.setQueryData(['event', String(copy.id)], copy)
      onClose()
      navigate(`/admin/events/${copy.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Duplicate failed')
    } finally {
      setBusy(false)
    }
  }

  // Rendered into <body> so the dialog's form is never nested inside the page's form.
  return createPortal(
    <dialog ref={ref} className="dialog" onClose={onClose} aria-labelledby="dup-title">
      <form onSubmit={submit} className="stack">
        <h2 id="dup-title" style={{ margin: 0 }}>Duplicate event</h2>
        <p className="muted small" style={{ margin: 0 }}>
          Copies the details and the whole lineup. The copy starts as a draft.
        </p>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </label>
        <label>
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose}>Cancel</button>
          <button className="primary" disabled={busy || !name.trim() || !date}>
            {busy ? 'Duplicating…' : 'Duplicate'}
          </button>
        </div>
      </form>
    </dialog>,
    document.body,
  )
}
