import { Link, useParams } from 'react-router'
import { formatDate, splitByDate } from '../../format.ts'
import type { EventSummary } from '../../types.ts'
import { useTeamEvents } from './TeamLayout.tsx'

function Row({ e, token }: { e: EventSummary; token: string }) {
  return (
    <li>
      <Link to={`/t/${token}/events/${e.id}`}>
        <div className="row spread" style={{ flexWrap: 'nowrap' }}>
          <div>
            <strong>{e.name}</strong>
            <div className="muted small">
              {formatDate(e.date)}
              {e.time && ` · ${e.time}`}
            </div>
          </div>
          {e.status === 'draft' && <span className="badge draft">draft</span>}
        </div>
      </Link>
    </li>
  )
}

export default function TeamHome() {
  const { token = '' } = useParams()
  const events = useTeamEvents(token)
  if (events.isPending) return <main className="team-page muted">Loading…</main>
  const { upcoming, past } = splitByDate(events.data ?? [])

  return (
    <main className="team-page">
      <h1>Upcoming</h1>
      {upcoming.length === 0 && <p className="muted">Nothing scheduled yet.</p>}
      <ul className="list" data-testid="team-upcoming">
        {upcoming.map((e) => <Row key={e.id} e={e} token={token} />)}
      </ul>
      {past.length > 0 && (
        <details className="past">
          <summary><h2 style={{ display: 'inline' }}>Past events</h2></summary>
          <ul className="list">
            {past.map((e) => <Row key={e.id} e={e} token={token} />)}
          </ul>
        </details>
      )}
    </main>
  )
}
