import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { api } from '../../api.ts'
import { searchSongs } from '../../lineup.ts'
import SongTabs from '../../components/SongTabs.tsx'
import type { Song } from '../../types.ts'

function useTeamSongs(token: string) {
  return useQuery({
    queryKey: ['team', token, 'songs'],
    queryFn: () => api<Song[]>(`/api/team/${token}/songs`),
  })
}

/** Read-only song library for the team: search and open a song. No adding or editing. */
export default function TeamSongs() {
  const { token = '' } = useParams()
  const [q, setQ] = useState('')
  const songs = useTeamSongs(token)
  const shown = searchSongs(songs.data ?? [], q)

  return (
    <main className="team-page">
      <h1>Songs</h1>
      <input
        type="search"
        placeholder="Search by title…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Search songs"
        style={{ width: '100%', marginBottom: '1rem' }}
      />
      {songs.isPending && <p className="muted">Loading…</p>}
      {songs.isError && <p className="error">{songs.error.message}</p>}
      {songs.data && shown.length === 0 && <p className="muted">{q ? 'No songs match.' : 'No songs yet.'}</p>}
      <ul className="list" data-testid="team-songs">
        {shown.map((s) => (
          <li key={s.id}>
            <Link to={`/t/${token}/songs/${s.id}`}>
              <strong>{s.title}</strong>
              {s.author && <span className="muted"> · {s.author}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  )
}

/** One library song for the team: lyrics, chords and its default YouTube link. */
export function TeamLibrarySong() {
  const { token = '', songId = '' } = useParams()
  const song = useQuery({
    queryKey: ['team', token, 'song', songId],
    queryFn: () => api<Song>(`/api/team/${token}/songs/${songId}`),
  })

  if (song.isPending) return <main className="team-page muted">Loading…</main>
  if (song.isError) return <main className="team-page error">{song.error.message}</main>
  const s = song.data

  return (
    <main className="team-page team-song">
      <h1 style={{ margin: '0 0 0.25rem' }}>{s.title}</h1>
      {s.author && <div className="muted">{s.author}</div>}
      <SongTabs song={s} videoUrl={s.youtube_url} token={token} />
    </main>
  )
}
