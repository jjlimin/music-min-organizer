import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { api } from '../../api.ts'
import EventView from '../../components/EventView.tsx'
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
      <EventView
        event={e}
        itemHref={(item) => `/t/${token}/events/${e.id}/items/${item.id}`}
        listTestId="team-lineup"
      />
    </main>
  )
}
