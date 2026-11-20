import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { api } from '../../api.ts'
import { formatDate } from '../../format.ts'
import type { EventDetail } from '../../types.ts'

export function useTeamEvent(token: string, eventId: string) {
  return useQuery({
    queryKey: ['team', token, 'event', eventId],
    queryFn: () => api<EventDetail>(`/api/team/${token}/events/${eventId}`),
  })
}

export default function TeamEvent() {
  const { token = '', eventId = '' } = useParams()
  const event = useTeamEvent(token, eventId)

  if (event.isPending) return <main className="team-page muted">Loading…</main>
  if (event.isError) return <main className="team-page error">{event.error.message}</main>
  const e = event.data

  return (
    <main className="team-page">
      <Link to={`/t/${token}`} className="small">← All events</Link>
      <h1 style={{ marginTop: '0.5rem' }}>
        {e.name} {e.status === 'draft' && <span className="badge draft">draft</span>}
      </h1>
      <p className="muted" style={{ marginTop: '-0.5rem' }}>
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

      <h2>Lineup</h2>
      {e.lineup.length === 0 && <p className="muted">No songs yet.</p>}
      <ol className="list team-lineup" data-testid="team-lineup">
        {e.lineup.map((item, i) => (
          <li key={item.id}>
            <Link to={`/t/${token}/events/${e.id}/items/${item.id}`}>
              <span className="lineup-pos">{i + 1}</span>
              <div>
                {item.label && <div className="item-label">{item.label}</div>}
                <strong>{item.song.title}</strong>
                {item.song.author && <span className="muted small"> · {item.song.author}</span>}
                {item.note && <div className="small muted">Note: {item.note}</div>}
              </div>
            </Link>
          </li>
        ))}
      </ol>
    </main>
  )
}
