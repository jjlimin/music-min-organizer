import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { Plus, Printer } from 'lucide-react'
import { api } from '../api.ts'
import EventDetailsModal from '../components/EventDetailsModal.tsx'
import EventExports from '../components/EventExports.tsx'
import EventView, { EditButton } from '../components/EventView.tsx'
import { AddSongModal, LineupItemModal } from '../components/LineupModals.tsx'
import Modal from '../components/Modal.tsx'
import { saveLineup, toInputs } from '../lineup.ts'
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
  const [reorderError, setReorderError] = useState('')
  const [showExports, setShowExports] = useState(false)
  const queryClient = useQueryClient()

  /** Show the new order at once, save it, and snap back to the saved order if that fails. */
  async function reorder(from: number, to: number) {
    const current = queryClient.getQueryData<EventDetail>(['event', id])
    if (!current) return
    const lineup = [...current.lineup]
    const [moved] = lineup.splice(from, 1)
    lineup.splice(to, 0, moved)
    setReorderError('')
    queryClient.setQueryData<EventDetail>(['event', id], { ...current, lineup })
    try {
      await saveLineup(queryClient, current.id, toInputs(lineup))
    } catch (err) {
      setReorderError(`The new order wasn't saved: ${err instanceof Error ? err.message : 'unknown error'}`)
      await queryClient.invalidateQueries({ queryKey: ['event', id] })
    }
  }

  if (event.isPending) return <p className="muted">Loading…</p>
  if (event.isError) return <p className="error">{event.error.message}</p>
  const e = event.data

  return (
    <div className="event-layout">
      <div className="event-main">
        <div className="row spread">
          <Link to="/admin" className="small">← Events</Link>
          {/* Phones and narrow windows: exports sit behind this button instead of the side panel. */}
          <button type="button" className="exports-toggle" onClick={() => setShowExports(true)}>
            <Printer size={18} aria-hidden="true" /> Print &amp; export
          </button>
        </div>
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
          onReorder={reorder}
          lineupMessage={reorderError && <p className="error notice" role="alert">{reorderError}</p>}
          itemAction={(i) => (
            <EditButton iconOnly label={`Edit song ${i + 1}`} onClick={() => setEditingItem(i)} />
          )}
        />
      </div>
      {/* Desktop: a panel that stays in view on the right while the lineup scrolls. */}
      <aside className="event-side card" aria-label="Print and export">
        <EventExports event={e} />
      </aside>
      {showExports && (
        <Modal
          title="Print & export"
          onClose={() => setShowExports(false)}
          footer={<button type="button" onClick={() => setShowExports(false)}>Close</button>}
        >
          <EventExports event={e} showHeading={false} />
        </Modal>
      )}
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
