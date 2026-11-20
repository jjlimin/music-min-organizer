import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api } from '../api.ts'
import type { Song } from '../types.ts'

export default function SongsPage() {
  const [q, setQ] = useState('')
  const songs = useQuery({
    queryKey: ['songs', q.trim()],
    queryFn: () => api<Song[]>(`/api/admin/songs?q=${encodeURIComponent(q.trim())}`),
    placeholderData: (prev) => prev,
  })

  return (
    <>
      <div className="row spread">
        <h1>Songs</h1>
        <Link className="button primary" to="/admin/songs/new">+ New song</Link>
      </div>
      <input
        type="search"
        placeholder="Search by title…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Search songs"
        style={{ width: '100%', marginBottom: '1rem' }}
      />
      {songs.isError && <p className="error">{songs.error.message}</p>}
      {songs.data && songs.data.length === 0 && (
        <p className="muted">{q ? 'No songs match.' : 'No songs yet. Add your first one.'}</p>
      )}
      <ul className="list">
        {songs.data?.map((s) => (
          <li key={s.id}>
            <Link to={`/admin/songs/${s.id}`}>
              <div className="row spread">
                <div>
                  <strong>{s.title}</strong>
                  {s.author && <span className="muted"> · {s.author}</span>}
                </div>
                <div className="row small">
                  {s.chord_file ? <span className="badge final">chords</span> : <span className="muted">no chords</span>}
                  {s.usage_count > 0 && (
                    <span className="muted">
                      used in {s.usage_count} event{s.usage_count === 1 ? '' : 's'}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
