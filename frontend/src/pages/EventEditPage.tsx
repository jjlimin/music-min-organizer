import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { api } from '../api.ts'
import ConfirmDialog from '../components/ConfirmDialog.tsx'
import DuplicateDialog from '../components/DuplicateDialog.tsx'
import EventExports from '../components/EventExports.tsx'
import LineupEditor, { newKey, type DraftItem } from '../components/LineupEditor.tsx'
import type { EventDetail, EventInput, LineupItemInput, Song, Suggestions } from '../types.ts'

type Form = {
  name: string
  event_type: string
  date: string
  time: string
  location: string
  notes: string
  playlist_url: string
  status: 'draft' | 'final'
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

function toDrafts(e: EventDetail): DraftItem[] {
  return e.lineup.map((i) => ({
    key: newKey(),
    song_id: i.song.id,
    label: i.label ?? '',
    youtube_url_override: i.youtube_url_override ?? '',
    note: i.note ?? '',
  }))
}

const orNull = (s: string) => (s.trim() ? s.trim() : null)

/** Comparable snapshot of what would be saved (ignores React keys). */
function snapshot(form: Form, items: DraftItem[]): string {
  return JSON.stringify([form, items.map(({ key: _key, ...rest }) => rest)])
}

export default function EventEditPage() {
  const { id } = useParams()
  const isNew = id === 'new'
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const event = useQuery({
    queryKey: ['event', id],
    queryFn: () => api<EventDetail>(`/api/admin/events/${id}`),
    enabled: !isNew,
  })
  const songs = useQuery({ queryKey: ['songs', ''], queryFn: () => api<Song[]>('/api/admin/songs?q=') })
  const suggestions = useQuery({
    queryKey: ['suggestions'],
    queryFn: () => api<Suggestions>('/api/admin/suggestions'),
  })

  const [form, setForm] = useState<Form>(EMPTY)
  const [items, setItems] = useState<DraftItem[]>([])
  const [savedSnapshot, setSavedSnapshot] = useState(snapshot(EMPTY, []))
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [duplicating, setDuplicating] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  // Moving to a different event (e.g. after Duplicate) must not carry over "Saved" or errors.
  // Going from "new" to the just-created id keeps the "Saved" message.
  const prevRouteId = useRef(id)
  useEffect(() => {
    if (prevRouteId.current !== id && prevRouteId.current !== 'new') {
      setMessage('')
      setError('')
    }
    prevRouteId.current = id
  }, [id])

  const loadedId = useRef<number | null>(null)
  useEffect(() => {
    if (event.data && loadedId.current !== event.data.id) {
      loadedId.current = event.data.id
      const f = toForm(event.data)
      const d = toDrafts(event.data)
      setForm(f)
      setItems(d)
      setSavedSnapshot(snapshot(f, d))
    }
  }, [event.data])

  const dirty = snapshot(form, items) !== savedSnapshot
  const set = (key: keyof Form) => (value: string) => setForm((f) => ({ ...f, [key]: value }))

  async function save(e?: FormEvent) {
    e?.preventDefault()
    setError('')
    setMessage('')
    const missing = items.findIndex((i) => i.song_id === null)
    if (missing >= 0) {
      setError(`Choose a song for lineup item ${missing + 1}, or remove it.`)
      return
    }
    setBusy(true)
    try {
      const body: EventInput = {
        name: form.name,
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
        : await api<EventDetail>(`/api/admin/events/${id}`, { method: 'PUT', json: body })
      const lineup: LineupItemInput[] = items.map((i) => ({
        song_id: i.song_id as number,
        label: orNull(i.label),
        youtube_url_override: orNull(i.youtube_url_override),
        note: orNull(i.note),
      }))
      const result = await api<EventDetail>(`/api/admin/events/${saved.id}/lineup`, { method: 'PUT', json: lineup })

      loadedId.current = result.id
      queryClient.setQueryData(['event', String(result.id)], result)
      queryClient.invalidateQueries({ queryKey: ['events'] })
      queryClient.invalidateQueries({ queryKey: ['suggestions'] })
      queryClient.invalidateQueries({ queryKey: ['songs'] })
      const f = toForm(result)
      const d = toDrafts(result)
      setForm(f)
      setItems(d)
      setSavedSnapshot(snapshot(f, d))
      setMessage('Saved')
      if (isNew) navigate(`/admin/events/${result.id}`, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setBusy(false)
    }
  }

  // Errors are shown inside the confirm dialog, which stays open.
  async function remove() {
    await api(`/api/admin/events/${id}`, { method: 'DELETE' })
    queryClient.invalidateQueries({ queryKey: ['events'] })
    navigate('/admin')
  }

  if (!isNew && event.isPending) return <p className="muted">Loading…</p>
  if (!isNew && event.isError) return <p className="error">{event.error.message}</p>

  return (
    <form onSubmit={save} className="stack">
      <div className="row spread">
        <div className="row">
          <Link to="/admin">← Events</Link>
          <h1 style={{ margin: 0 }}>{isNew ? 'New event' : event.data?.name}</h1>
          {!isNew && event.data && <span className={`badge ${event.data.status}`}>{event.data.status}</span>}
        </div>
        <div className="row">
          {message && !dirty && <span className="ok small">{message}</span>}
          {dirty && <span className="muted small">Unsaved changes</span>}
          {!isNew && (
            <button
              type="button"
              disabled={dirty}
              title={dirty ? 'Save your changes first' : 'Copy this event for another date'}
              onClick={() => setDuplicating(true)}
            >
              Duplicate
            </button>
          )}
          <button className="primary" disabled={busy || !form.name.trim() || !form.date}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
      {error && <p className="error notice">{error}</p>}

      <section className="card">
        <datalist id="event-type-suggestions">
          {suggestions.data?.event_types.map((t) => <option key={t} value={t} />)}
        </datalist>
        <div className="grid2">
          <label>
            Name
            <input value={form.name} onChange={(e) => set('name')(e.target.value)} placeholder="e.g. Sunday Mass" required />
          </label>
          <label>
            Type
            <input list="event-type-suggestions" value={form.event_type} onChange={(e) => set('event_type')(e.target.value)} placeholder="e.g. Mass" />
          </label>
          <label>
            Date
            <input type="date" value={form.date} onChange={(e) => set('date')(e.target.value)} required />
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
          <label>
            YouTube playlist link
            <input
              type="url"
              value={form.playlist_url}
              onChange={(e) => set('playlist_url')(e.target.value)}
              placeholder="https://www.youtube.com/playlist?list=…"
            />
          </label>
        </div>
        <label style={{ marginTop: '0.8rem' }}>
          Notes for the team
          <textarea rows={2} value={form.notes} onChange={(e) => set('notes')(e.target.value)} placeholder="e.g. Call time 8:15" />
        </label>
      </section>

      <section>
        <h2>Lineup</h2>
        <LineupEditor
          items={items}
          onChange={setItems}
          songs={songs.data ?? []}
          labels={suggestions.data?.labels ?? []}
        />
      </section>

      {!isNew && event.data && <EventExports event={event.data} dirty={dirty} />}

      {!isNew && (
        <div className="row">
          <button type="button" className="danger" onClick={() => setConfirmingDelete(true)}>Delete event</button>
        </div>
      )}
      {confirmingDelete && (
        <ConfirmDialog title={`Delete "${event.data?.name ?? form.name}"?`} confirmLabel="Delete event" danger
          onConfirm={remove} onCancel={() => setConfirmingDelete(false)}>
          <p>The songs stay in the library.</p>
        </ConfirmDialog>
      )}
      {duplicating && event.data && (
        <DuplicateDialog event={event.data} onClose={() => setDuplicating(false)} />
      )}
    </form>
  )
}
