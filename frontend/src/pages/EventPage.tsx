import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { Plus } from 'lucide-react'
import { api } from '../api.ts'
import EventDetailsModal from '../components/EventDetailsModal.tsx'
import EventExports from '../components/EventExports.tsx'
import EventView, { EditButton } from '../components/EventView.tsx'
import { AddSongModal, LineupItemModal } from '../components/LineupModals.tsx'
import type { EventDetail } from '../types.ts'

/** Admin event page: the same read-only view members see, plus an Edit button per section. */
export default function EventPage() {
  const { id = '' } = useParams()
  const event = useQuery({
    queryKey: ['event', id],
    queryFn: () => api<EventDetail>(`/api/admin/events/${id}`),
  })
  const [editingDetails, setEditingDetails] = useState(false)
  const [adding, setAdding] = useState(false)
  const [editingItem, setEditingItem] = useState<number | null>(null)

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
          lineupAction={
            <button type="button" className="primary" onClick={() => setAdding(true)}>
              <Plus size={18} aria-hidden="true" /> Add song
            </button>
          }
          itemAction={(i) => (
            <EditButton iconOnly label={`Edit song ${i + 1}`} onClick={() => setEditingItem(i)} />
          )}
        />
      </div>
      <EventExports event={e} dirty={false} />
      {editingDetails && (
        // key: a fresh form each time it opens, filled from the latest saved event
        <EventDetailsModal key={e.updated_at} event={e} onClose={() => setEditingDetails(false)} />
      )}
      {adding && <AddSongModal event={e} onClose={() => setAdding(false)} />}
      {editingItem !== null && e.lineup[editingItem] && (
        <LineupItemModal event={e} index={editingItem} onClose={() => setEditingItem(null)} />
      )}
    </div>
  )
}
