import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { api } from '../api.ts'
import EventDetailsModal from '../components/EventDetailsModal.tsx'
import EventExports from '../components/EventExports.tsx'
import EventView, { EditButton } from '../components/EventView.tsx'
import type { EventDetail } from '../types.ts'

/** Admin event page: the same read-only view members see, plus an Edit button per section. */
export default function EventPage() {
  const { id = '' } = useParams()
  const event = useQuery({
    queryKey: ['event', id],
    queryFn: () => api<EventDetail>(`/api/admin/events/${id}`),
  })
  const [editingDetails, setEditingDetails] = useState(false)

  if (event.isPending) return <p className="muted">Loading…</p>
  if (event.isError) return <p className="error">{event.error.message}</p>
  const e = event.data

  return (
    <div className="stack">
      <div>
        <Link to="/admin" className="small">← Events</Link>
        <EventView
          event={e}
          itemHref={(item) => `/admin/songs/${item.song.id}`}
          listTestId="lineup"
          detailsAction={<EditButton label="Edit event details" onClick={() => setEditingDetails(true)} />}
        />
      </div>
      <EventExports event={e} dirty={false} />
      {editingDetails && (
        // key: a fresh form each time it opens, filled from the latest saved event
        <EventDetailsModal key={e.updated_at} event={e} onClose={() => setEditingDetails(false)} />
      )}
    </div>
  )
}
