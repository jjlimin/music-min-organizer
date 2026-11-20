import { Link, useParams, useSearchParams } from 'react-router'
import ChordSheetView from '../../components/ChordSheetView.tsx'
import { chunkLyrics } from '../../lyrics.ts'
import { useTeamEvent } from './TeamEvent.tsx'

export default function TeamSong() {
  const { token = '', eventId = '', itemId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'chords' ? 'chords' : 'lyrics'
  const event = useTeamEvent(token, eventId)

  if (event.isPending) return <main className="team-page muted">Loading…</main>
  if (event.isError) return <main className="team-page error">{event.error.message}</main>

  const lineup = event.data.lineup
  const index = lineup.findIndex((i) => String(i.id) === itemId)
  if (index < 0) return <main className="team-page">This song is no longer in the lineup.</main>
  const item = lineup[index]
  const prev = lineup[index - 1]
  const next = lineup[index + 1]
  const keepView = view === 'chords' ? '?view=chords' : ''
  const itemUrl = (id: number) => `/t/${token}/events/${eventId}/items/${id}${keepView}`

  return (
    <main className="team-page team-song">
      <Link to={`/t/${token}/events/${eventId}`} className="small">← {event.data.name}</Link>
      <div className="muted small" style={{ marginTop: '0.75rem' }}>
        {index + 1} of {lineup.length}{item.label && ` · ${item.label}`}
      </div>
      <h1 style={{ margin: '0.1rem 0 0.25rem' }}>{item.song.title}</h1>
      {item.song.author && <div className="muted">{item.song.author}</div>}
      {item.note && <p className="notice">Note: {item.note}</p>}

      <div className="row" style={{ margin: '0.9rem 0' }}>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={view === 'lyrics'} className={view === 'lyrics' ? 'on' : ''} onClick={() => setParams({})}>
            Lyrics
          </button>
          <button role="tab" aria-selected={view === 'chords'} className={view === 'chords' ? 'on' : ''} onClick={() => setParams({ view: 'chords' })}>
            Chords
          </button>
        </div>
        {item.video_url && (
          <a className="button" href={item.video_url} target="_blank" rel="noreferrer" data-testid="video-link">
            ▶ YouTube
          </a>
        )}
      </div>

      {view === 'lyrics' ? (
        <div className="team-lyrics" data-testid="team-lyrics">
          {chunkLyrics(item.song.lyrics).map((stanza, i) => <p key={i}>{stanza}</p>)}
          {!item.song.lyrics.trim() && <p className="muted">No lyrics for this song yet.</p>}
        </div>
      ) : item.song.chord_file ? (
        <ChordSheetView src={`/api/team/${token}/songs/${item.song.id}/chord-file`} file={item.song.chord_file} />
      ) : (
        <p className="muted">No chord sheet for this song yet.</p>
      )}

      <nav className="prev-next">
        {prev ? <Link className="button" to={itemUrl(prev.id)}>← {prev.song.title}</Link> : <span />}
        {next ? <Link className="button" to={itemUrl(next.id)}>{next.song.title} →</Link> : <span />}
      </nav>
    </main>
  )
}
