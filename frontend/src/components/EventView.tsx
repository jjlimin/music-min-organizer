import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Pencil } from 'lucide-react'
import { formatDate } from '../format.ts'
import SortableLineup from './SortableLineup.tsx'
import type { EventDetail, LineupItem } from '../types.ts'

type Props = {
  event: EventDetail
  /** Where each lineup row links to (team: the song view; admin: the song's edit page). */
  itemHref: (item: LineupItem) => string
  /** Admin only: controls at the top right of the details section (e.g. an Edit button). */
  detailsAction?: ReactNode
  /** Controls at the top right of the lineup section (admin: add song; team: chord packet). */
  lineupAction?: ReactNode
  /** Admin only: a control at the end of each lineup row (e.g. its Edit button). */
  itemAction?: (index: number) => ReactNode
  /** Admin only: makes rows draggable; called with the old and new position after a drop. */
  onReorder?: (from: number, to: number) => void
  /** Shown under the lineup heading (e.g. a failed save, chord packet warning). */
  lineupMessage?: ReactNode
  listTestId?: string
}

/** Read-only event page content, shared by the team view and the admin event page. */
export default function EventView({
  event: e, itemHref, detailsAction, lineupAction, itemAction, onReorder, lineupMessage, listTestId,
}: Props) {
  const row = (item: LineupItem, i: number) => (
    <>
      <Link to={itemHref(item)}>
        <span className="lineup-pos">{i + 1}</span>
        <div>
          {item.label && <div className="item-label">{item.label}</div>}
          <strong>{item.song.title}</strong>
          {item.song.author && <span className="muted small"> · {item.song.author}</span>}
          {item.note && <div className="small muted">Note: {item.note}</div>}
        </div>
      </Link>
      {itemAction?.(i)}
    </>
  )

  return (
    <>
      <section className="event-details">
        <div className="section-head">
          <h1>
            {e.name} {e.status === 'draft' && <span className="badge draft">draft</span>}
          </h1>
          {detailsAction}
        </div>
        <p className="muted event-meta">
          {e.event_type && `${e.event_type} · `}
          {formatDate(e.date)}
          {e.time && ` · ${e.time}`}
          {e.location && ` · ${e.location}`}
        </p>
        {e.notes && <p className="notice" style={{ whiteSpace: 'pre-wrap' }}>{e.notes}</p>}
        {e.playlist_url && (
          <p>
            <a className="button" href={e.playlist_url} target="_blank" rel="noreferrer">▶ Playlist on YouTube</a>
          </p>
        )}
      </section>

      <section className="event-lineup">
        <div className="section-head">
          <h2>Lineup</h2>
          {lineupAction}
        </div>
        {lineupMessage}
        {e.lineup.length === 0 && <p className="muted">No songs yet.</p>}
        {onReorder ? (
          <SortableLineup
            items={e.lineup}
            onReorder={onReorder}
            renderItem={row}
            className="list team-lineup"
            testId={listTestId}
          />
        ) : (
          <ol className="list team-lineup" data-testid={listTestId}>
            {e.lineup.map((item, i) => (
              <li key={item.id} className={itemAction ? 'with-action' : undefined}>{row(item, i)}</li>
            ))}
          </ol>
        )}
      </section>
    </>
  )
}

/** The small "Edit" button used at the top right of an editable section (or icon-only on a row). */
export function EditButton({ label, onClick, iconOnly = false }: { label: string; onClick: () => void; iconOnly?: boolean }) {
  return (
    <button type="button" className={`edit-btn${iconOnly ? ' icon-only' : ''}`} aria-label={label} title={label} onClick={onClick}>
      <Pencil size={16} aria-hidden="true" />
      {!iconOnly && <span>Edit</span>}
    </button>
  )
}
