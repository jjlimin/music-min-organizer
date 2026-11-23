import { useQuery } from '@tanstack/react-query'
import { Outlet, useParams } from 'react-router'
import { CalendarDays, Music, Settings } from 'lucide-react'
import { api, ApiError } from '../../api.ts'
import Shell from '../../components/Sidebar.tsx'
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

  // Same sidebar as the admin, minus anything that changes data (no Log out: members never log in).
  const nav = [
    { to: `/t/${token}`, label: 'Events', icon: CalendarDays, end: true },
    { to: `/t/${token}/songs`, label: 'Songs', icon: Music },
    { to: `/t/${token}/settings`, label: 'Settings', icon: Settings },
  ]
  return (
    <Shell nav={nav}>
      {events.isError ? (
        <main className="team-page"><p className="error">Can't load: {events.error.message}</p></main>
      ) : (
        <Outlet />
      )}
    </Shell>
  )
}
