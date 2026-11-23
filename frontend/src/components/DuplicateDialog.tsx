import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { api } from '../api.ts'
import Modal from './Modal.tsx'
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
  const [name, setName] = useState(event.name)
  const suggestedDate = plusSevenDays(event.date)
  const [date, setDate] = useState(suggestedDate)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  async function submit() {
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

  return (
    <Modal
      title="Duplicate event"
      onClose={onClose}
      onSubmit={submit}
      dirty={name !== event.name || date !== suggestedDate}
      footer={
        <>
          <button type="button" onClick={onClose}>Cancel</button>
          <button className="primary" disabled={busy || !name.trim() || !date}>
            {busy ? 'Duplicating…' : 'Duplicate'}
          </button>
        </>
      }
    >
      <p className="muted small">Copies the details and the whole lineup. The copy starts as a draft.</p>
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
      </label>
      <label>
        Date
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
      </label>
      {error && <p className="error">{error}</p>}
    </Modal>
  )
}
