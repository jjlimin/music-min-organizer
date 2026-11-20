import { useQuery } from '@tanstack/react-query'
import { Link, Outlet, useParams } from 'react-router'
import { api, ApiError } from '../../api.ts'
import type { EventSummary } from '../../types.ts'

/** Shared data hook: the team's event list (also used to validate the token). */
export function useTeamEvents(token: string) {
  return useQuery({
    queryKey: ['team', token, 'events'],
    queryFn: () => api<EventSummary[]>(`/api/team/${token}/events`),
  })
}

export function InvalidLink() {
  return (
    <main className="team-page">
      <h1>Link not valid</h1>
      <p className="muted">
        This team link has changed or is wrong. Ask your music director for the current link.
      </p>
    </main>
  )
}

export default function TeamLayout() {
  const { token = '' } = useParams()
  const events = useTeamEvents(token)

  if (events.error instanceof ApiError && events.error.status === 404) return <InvalidLink />

  return (
    <div className="team">
      <header className="team-bar">
        <Link to={`/t/${token}`} className="brand">Music Ministry</Link>
      </header>
      {events.isError ? (
        <main className="team-page"><p className="error">Can't load: {events.error.message}</p></main>
      ) : (
        <Outlet />
      )}
    </div>
  )
}
