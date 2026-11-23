import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api } from '../api.ts'
import { formatDate, splitByDate } from '../format.ts'
import DuplicateDialog from '../components/DuplicateDialog.tsx'
import EventDetailsModal from '../components/EventDetailsModal.tsx'
import type { EventSummary } from '../types.ts'

function EventRow({ e, onDuplicate }: { e: EventSummary; onDuplicate: (e: EventSummary) => void }) {
  return (
    <li className="event-li">
      <Link to={`/admin/events/${e.id}`}>
        <div className="row spread">
          <div>
            <strong>{e.name}</strong>
            {e.event_type && <span className="muted"> · {e.event_type}</span>}
            <div className="muted small">
              {formatDate(e.date)}
              {e.time && ` · ${e.time}`}
              {e.location && ` · ${e.location}`}
            </div>
          </div>
          <div className="row small">
            <span className="muted">{e.item_count} song{e.item_count === 1 ? '' : 's'}</span>
            <span className={`badge ${e.status}`}>{e.status}</span>
          </div>
        </div>
      </Link>
      <button type="button" className="icon" aria-label={`Duplicate ${e.name} ${e.date}`} onClick={() => onDuplicate(e)}>
        Duplicate
      </button>
    </li>
  )
}

export default function EventsPage() {
  const events = useQuery({ queryKey: ['events'], queryFn: () => api<EventSummary[]>('/api/admin/events') })
  const { upcoming, past } = splitByDate(events.data ?? [])
  const [duplicating, setDuplicating] = useState<EventSummary | null>(null)
  const [creating, setCreating] = useState(false)

  return (
    <>
      <div className="row spread">
        <h1>Events</h1>
        <button type="button" className="primary" onClick={() => setCreating(true)}>+ New event</button>
      </div>
      {events.isError && <p className="error">{events.error.message}</p>}
      {events.isPending && <p className="muted">Loading…</p>}

      <h2>Upcoming</h2>
      {events.data && upcoming.length === 0 && <p className="muted">No upcoming events.</p>}
      <ul className="list" data-testid="upcoming">
        {upcoming.map((e) => <EventRow key={e.id} e={e} onDuplicate={setDuplicating} />)}
      </ul>

      {past.length > 0 && (
        <details className="past">
          <summary><h2 style={{ display: 'inline' }}>Past events ({past.length})</h2></summary>
          <ul className="list" data-testid="past">
            {past.map((e) => <EventRow key={e.id} e={e} onDuplicate={setDuplicating} />)}
          </ul>
        </details>
      )}
      {creating && <EventDetailsModal onClose={() => setCreating(false)} />}
      {duplicating && <DuplicateDialog event={duplicating} onClose={() => setDuplicating(null)} />}
    </>
  )
}
