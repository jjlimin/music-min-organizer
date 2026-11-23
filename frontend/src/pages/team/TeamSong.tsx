import { Link, useParams, useSearchParams } from 'react-router'
import SongTabs from '../../components/SongTabs.tsx'
import { useTeamEvent } from './TeamEvent.tsx'

export default function TeamSong() {
  const { token = '', eventId = '', itemId = '' } = useParams()
  const [params] = useSearchParams()
  const event = useTeamEvent(token, eventId)

  if (event.isPending) return <main className="team-page muted">Loading…</main>
  if (event.isError) return <main className="team-page error">{event.error.message}</main>

  const lineup = event.data.lineup
  const index = lineup.findIndex((i) => String(i.id) === itemId)
  if (index < 0) return <main className="team-page">This song is no longer in the lineup.</main>
  const item = lineup[index]
  const prev = lineup[index - 1]
  const next = lineup[index + 1]
  const keepView = params.get('view') === 'chords' ? '?view=chords' : ''
  const itemUrl = (id: number) => `/t/${token}/events/${eventId}/items/${id}${keepView}`

  return (
    <main className="team-page team-song">
      <div className="muted small">
        {event.data.name} · {index + 1} of {lineup.length}{item.label && ` · ${item.label}`}
      </div>
      <h1 style={{ margin: '0.1rem 0 0.25rem' }}>{item.song.title}</h1>
      {item.song.author && <div className="muted">{item.song.author}</div>}
      {item.note && <p className="notice">Note: {item.note}</p>}

      <SongTabs song={item.song} videoUrl={item.video_url} token={token} />

      <nav className="prev-next">
        {prev ? <Link className="button" to={itemUrl(prev.id)}>← {prev.song.title}</Link> : <span />}
        {next ? <Link className="button" to={itemUrl(next.id)}>{next.song.title} →</Link> : <span />}
      </nav>
    </main>
  )
}
