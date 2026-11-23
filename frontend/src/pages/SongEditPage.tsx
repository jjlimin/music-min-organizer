import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { api } from '../api.ts'
import ChordSheetView from '../components/ChordSheetView.tsx'
import ConfirmDialog from '../components/ConfirmDialog.tsx'
import SlideEditor from '../components/SlideEditor.tsx'
import type { Song, SongInput } from '../types.ts'

const EMPTY: SongInput = { title: '', author: '', lyrics: '', youtube_url: '' }

function toForm(song: Song): SongInput {
  return {
    title: song.title,
    author: song.author ?? '',
    lyrics: song.lyrics,
    youtube_url: song.youtube_url ?? '',
  }
}

export default function SongEditPage() {
  const { id } = useParams()
  const isNew = id === 'new'
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const fileInput = useRef<HTMLInputElement>(null)

  const song = useQuery({
    queryKey: ['song', id],
    queryFn: () => api<Song>(`/api/admin/songs/${id}`),
    enabled: !isNew,
  })

  const [form, setForm] = useState<SongInput>(EMPTY)
  const [saved, setSaved] = useState<SongInput>(EMPTY)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState<'chords' | 'song' | null>(null)

  // Fill the form once per song; later updates (e.g. chord upload) must not wipe unsaved edits.
  const loadedId = useRef<number | null>(null)
  useEffect(() => {
    if (song.data && loadedId.current !== song.data.id) {
      loadedId.current = song.data.id
      setForm(toForm(song.data))
      setSaved(toForm(song.data))
    }
  }, [song.data])

  const dirty = JSON.stringify(form) !== JSON.stringify(saved)
  const set = (key: keyof SongInput) => (value: string) => setForm((f) => ({ ...f, [key]: value }))

  function afterChange(updated: Song) {
    queryClient.setQueryData(['song', String(updated.id)], updated)
    queryClient.invalidateQueries({ queryKey: ['songs'] })
  }

  async function save(e?: FormEvent) {
    e?.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const body = { ...form, author: form.author || null, youtube_url: form.youtube_url || null }
      const result = isNew
        ? await api<Song>('/api/admin/songs', { method: 'POST', json: body })
        : await api<Song>(`/api/admin/songs/${id}`, { method: 'PUT', json: body })
      loadedId.current = result.id
      afterChange(result)
      setForm(toForm(result))
      setSaved(toForm(result))
      setMessage('Saved')
      if (isNew) navigate(`/admin/songs/${result.id}`, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setBusy(false)
    }
  }

  async function uploadChords(file: File) {
    setError('')
    setMessage('')
    const data = new FormData()
    data.append('file', file)
    try {
      const updated = await api<Song>(`/api/admin/songs/${id}/chord-file`, { method: 'PUT', body: data })
      afterChange(updated)
      setMessage('Chord sheet uploaded')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  // Errors are shown inside the confirm dialog, which stays open.
  async function removeChords() {
    afterChange(await api<Song>(`/api/admin/songs/${id}/chord-file`, { method: 'DELETE' }))
    setConfirming(null)
  }

  async function remove() {
    await api(`/api/admin/songs/${id}`, { method: 'DELETE' })
    queryClient.invalidateQueries({ queryKey: ['songs'] })
    navigate('/admin/songs')
  }

  if (!isNew && song.isPending) return <p className="muted">Loading…</p>
  if (!isNew && song.isError) return <p className="error">{song.error.message}</p>

  const chordSrc = `/api/admin/songs/${id}/chord-file?v=${encodeURIComponent(song.data?.updated_at ?? '')}`

  return (
    <form onSubmit={save} className="stack">
      <div className="row spread">
        <div className="row">
          <Link to="/admin/songs">← Songs</Link>
          <h1 style={{ margin: 0 }}>{isNew ? 'New song' : saved.title}</h1>
        </div>
        <div className="row">
          {message && !dirty && <span className="ok small">{message}</span>}
          {dirty && <span className="muted small">Unsaved changes</span>}
          <button className="primary" disabled={busy || !form.title.trim()}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
      {error && <p className="error notice">{error}</p>}

      <div className="grid2">
        <label>
          Title
          <input value={form.title} onChange={(e) => set('title')(e.target.value)} required />
        </label>
        <label>
          Author / artist
          <input value={form.author ?? ''} onChange={(e) => set('author')(e.target.value)} />
        </label>
        <label>
          YouTube link (default version)
          <input
            type="url"
            placeholder="https://www.youtube.com/watch?v=…"
            value={form.youtube_url ?? ''}
            onChange={(e) => set('youtube_url')(e.target.value)}
          />
        </label>
      </div>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Chord sheet</h2>
        {isNew ? (
          <p className="muted small">Save the song first, then upload its chord sheet.</p>
        ) : (
          <div className="stack">
            {song.data?.chord_file ? (
              <>
                <ChordSheetView src={chordSrc} file={song.data.chord_file} />
                <div className="row">
                  <button type="button" onClick={() => fileInput.current?.click()}>Replace…</button>
                  <button type="button" className="danger" onClick={() => setConfirming('chords')}>Remove</button>
                </div>
              </>
            ) : (
              <div className="row">
                <button type="button" onClick={() => fileInput.current?.click()}>Upload PDF or image…</button>
                <span className="muted small">PDF, PNG or JPG, up to 20 MB</span>
              </div>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              hidden
              data-testid="chord-input"
              onChange={(e) => e.target.files?.[0] && uploadChords(e.target.files[0])}
            />
          </div>
        )}
      </section>

      <section className="lyrics-editor">
        <label>
          Lyrics
          <span className="muted small" style={{ fontWeight: 400 }}>
            Leave a blank line between slides. You can also split or join slides in the preview.
          </span>
          <textarea
            rows={22}
            value={form.lyrics}
            onChange={(e) => set('lyrics')(e.target.value)}
            spellCheck={false}
          />
        </label>
        <div>
          <div className="label-like">Slide preview</div>
          <SlideEditor lyrics={form.lyrics} onChange={set('lyrics')} emptyText="Type lyrics to see the slides." />
        </div>
      </section>

      {!isNew && (
        <div className="row">
          <button type="button" className="danger" onClick={() => setConfirming('song')}>Delete song</button>
        </div>
      )}
      {confirming === 'chords' && (
        <ConfirmDialog title="Remove this chord sheet?" confirmLabel="Remove" danger
          onConfirm={removeChords} onCancel={() => setConfirming(null)}>
          <p>You can upload a new one any time.</p>
        </ConfirmDialog>
      )}
      {confirming === 'song' && (
        <ConfirmDialog title={`Delete "${saved.title}"?`} confirmLabel="Delete song" danger
          onConfirm={remove} onCancel={() => setConfirming(null)}>
          <p>The song is removed from the library. This can't be undone.</p>
        </ConfirmDialog>
      )}
    </form>
  )
}
