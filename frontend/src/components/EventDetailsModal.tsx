import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { api } from '../api.ts'
import ConfirmDialog from './ConfirmDialog.tsx'
import Modal from './Modal.tsx'
import type { EventDetail, EventInput, EventStatus, Suggestions } from '../types.ts'

type Form = {
  name: string
  event_type: string
  date: string
  time: string
  location: string
  notes: string
  playlist_url: string
  status: EventStatus
}

const EMPTY: Form = {
  name: '', event_type: '', date: '', time: '', location: '', notes: '', playlist_url: '', status: 'draft',
}

function toForm(e: EventDetail): Form {
  return {
    name: e.name,
    event_type: e.event_type ?? '',
    date: e.date,
    time: e.time ?? '',
    location: e.location ?? '',
    notes: e.notes ?? '',
    playlist_url: e.playlist_url ?? '',
    status: e.status,
  }
}

const orNull = (s: string) => (s.trim() ? s.trim() : null)

type Props = {
  /** The event to edit; leave out to create a new one. */
  event?: EventDetail
  onClose: () => void
}

/**
 * Event details only (no lineup). Creating saves and opens the new event's page;
 * editing saves and closes. Delete lives here too, behind a confirmation.
 */
export default function EventDetailsModal({ event, onClose }: Props) {
  const isNew = !event
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const suggestions = useQuery({
    queryKey: ['suggestions'],
    queryFn: () => api<Suggestions>('/api/admin/suggestions'),
  })
  const [initial] = useState<Form>(() => (event ? toForm(event) : EMPTY))
  const [form, setForm] = useState<Form>(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const dirty = JSON.stringify(form) !== JSON.stringify(initial)
  const set = (key: keyof Form) => (value: string) => setForm((f) => ({ ...f, [key]: value }))

  async function save() {
    setError('')
    if (!form.name.trim()) return setError('Give the event a name.')
    if (!form.date) return setError('Choose a date.')
    setBusy(true)
    try {
      const body: EventInput = {
        name: form.name.trim(),
        event_type: orNull(form.event_type),
        date: form.date,
        time: orNull(form.time),
        location: orNull(form.location),
        notes: orNull(form.notes),
        playlist_url: orNull(form.playlist_url),
        status: form.status,
      }
      const saved = isNew
        ? await api<EventDetail>('/api/admin/events', { method: 'POST', json: body })
        : await api<EventDetail>(`/api/admin/events/${event.id}`, { method: 'PUT', json: body })
      queryClient.setQueryData(['event', String(saved.id)], saved)
      queryClient.invalidateQueries({ queryKey: ['events'] })
      queryClient.invalidateQueries({ queryKey: ['suggestions'] })
      onClose()
      if (isNew) navigate(`/admin/events/${saved.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
      setBusy(false)
    }
  }

  async function remove() {
    if (!event) return
    await api(`/api/admin/events/${event.id}`, { method: 'DELETE' })
    queryClient.removeQueries({ queryKey: ['event', String(event.id)] })
    queryClient.invalidateQueries({ queryKey: ['events'] })
    navigate('/admin')
  }

  return (
    <Modal
      title={isNew ? 'New event' : 'Edit event details'}
      onClose={onClose}
      onSubmit={save}
      dirty={dirty}
      footer={
        <>
          {!isNew && (
            <button type="button" className="danger footer-start" onClick={() => setConfirmingDelete(true)}>
              Delete event
            </button>
          )}
          <button type="button" onClick={onClose}>Cancel</button>
          <button className="primary" disabled={busy}>
            {busy ? 'Saving…' : isNew ? 'Create event' : 'Save'}
          </button>
        </>
      }
    >
      {isNew && <p className="muted small">You'll add songs on the event's page next.</p>}
      <datalist id="event-type-suggestions">
        {suggestions.data?.event_types.map((t) => <option key={t} value={t} />)}
      </datalist>
      <div className="grid2">
        <label>
          Name
          <input value={form.name} onChange={(e) => set('name')(e.target.value)} placeholder="e.g. Sunday Mass" autoFocus />
        </label>
        <label>
          Type
          <input list="event-type-suggestions" value={form.event_type} onChange={(e) => set('event_type')(e.target.value)} placeholder="e.g. Mass" />
        </label>
        <label>
          Date
          <input type="date" value={form.date} onChange={(e) => set('date')(e.target.value)} />
        </label>
        <label>
          Time
          <input type="time" value={form.time} onChange={(e) => set('time')(e.target.value)} />
        </label>
        <label>
          Location
          <input value={form.location} onChange={(e) => set('location')(e.target.value)} />
        </label>
        <label>
          Status
          <select value={form.status} onChange={(e) => set('status')(e.target.value)}>
            <option value="draft">Draft</option>
            <option value="final">Final</option>
          </select>
        </label>
      </div>
      <label>
        YouTube playlist link
        <input
          type="url"
          value={form.playlist_url}
          onChange={(e) => set('playlist_url')(e.target.value)}
          placeholder="https://www.youtube.com/playlist?list=…"
        />
      </label>
      <label>
        Notes for the team
        <textarea rows={2} value={form.notes} onChange={(e) => set('notes')(e.target.value)} placeholder="e.g. Call time 8:15" />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      {confirmingDelete && event && (
        <ConfirmDialog
          title={`Delete "${event.name}"?`}
          confirmLabel="Delete event"
          danger
          onConfirm={remove}
          onCancel={() => setConfirmingDelete(false)}
        >
          <p>The songs stay in the library.</p>
        </ConfirmDialog>
      )}
    </Modal>
  )
}
