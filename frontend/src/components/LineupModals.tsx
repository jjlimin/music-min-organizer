import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api.ts'
import { createSong, orNull, saveLineup, toInputs } from '../lineup.ts'
import ConfirmDialog from './ConfirmDialog.tsx'
import Modal from './Modal.tsx'
import SongPicker, { type SongChoice } from './SongPicker.tsx'
import type { EventDetail, LineupItemInput, Song, SongSummary, Suggestions } from '../types.ts'

type Extras = { label: string; youtube: string; note: string }

function useLibrary() {
  const songs = useQuery({ queryKey: ['songs', ''], queryFn: () => api<Song[]>('/api/admin/songs?q=') })
  const suggestions = useQuery({
    queryKey: ['suggestions'],
    queryFn: () => api<Suggestions>('/api/admin/suggestions'),
  })
  return { songs, labels: suggestions.data?.labels ?? [] }
}

/**
 * Turn the picked song into a library song. A new title is created first, unless the
 * library already has that exact title (then that song is used instead of a duplicate).
 */
async function resolveSong(
  queryClient: ReturnType<typeof useQueryClient>,
  choice: SongChoice,
  newTitle: string,
  songs: Song[],
): Promise<SongSummary> {
  if (choice.kind === 'existing') return choice.song
  const wanted = newTitle.trim().toLowerCase()
  return songs.find((s) => s.title.trim().toLowerCase() === wanted) ?? (await createSong(queryClient, newTitle))
}

/** Title of the chosen song: big and read-only for a library song, an editable field for a new one. */
function ChosenSong({ choice, title, setTitle, onChange }: {
  choice: SongChoice
  title: string
  setTitle: (t: string) => void
  onChange: () => void
}) {
  return (
    <div className="chosen-song">
      {choice.kind === 'existing' ? (
        <div className="chosen-title">
          <strong>{choice.song.title}</strong>
          {choice.song.author && <span className="muted"> · {choice.song.author}</span>}
        </div>
      ) : (
        <label className="title-field">
          Song title
          <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
          <span className="muted small">New song. Add lyrics and chords later on its page.</span>
        </label>
      )}
      <button type="button" className="link small" onClick={onChange}>Change song</button>
    </div>
  )
}

/** Label, per-event YouTube link and note: optional, so they are visually secondary. */
function ExtraFields({ value, onChange, labels, defaultYoutube }: {
  value: Extras
  onChange: (v: Extras) => void
  labels: string[]
  defaultYoutube: string | null
}) {
  const set = (key: keyof Extras) => (e: { target: { value: string } }) => onChange({ ...value, [key]: e.target.value })
  return (
    <fieldset className="extra-fields" aria-label="Optional details">
      <p className="extra-title">Optional</p>
      <datalist id="label-suggestions">
        {labels.map((l) => <option key={l} value={l} />)}
      </datalist>
      <label>
        Label
        <input list="label-suggestions" placeholder="e.g. Entrance" value={value.label} onChange={set('label')} />
      </label>
      <label>
        YouTube link
        <input
          type="url"
          placeholder={defaultYoutube ? `Default: ${defaultYoutube}` : 'Optional link for this event'}
          value={value.youtube}
          onChange={set('youtube')}
        />
      </label>
      <label>
        Note
        <input placeholder="e.g. Skip verse 3" value={value.note} onChange={set('note')} />
      </label>
    </fieldset>
  )
}

const toItem = (songId: number, x: Extras): LineupItemInput => ({
  song_id: songId,
  label: orNull(x.label),
  youtube_url_override: orNull(x.youtube),
  note: orNull(x.note),
})

/** "Add song": search first (typing works right away), then optional extras, then add to the end. */
export function AddSongModal({ event, onClose }: { event: EventDetail; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { songs, labels } = useLibrary()
  const [choice, setChoice] = useState<SongChoice | null>(null)
  const [title, setTitle] = useState('')
  const [extras, setExtras] = useState<Extras>({ label: '', youtube: '', note: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function pick(c: SongChoice) {
    setChoice(c)
    setTitle(c.kind === 'new' ? c.title : '')
    setError('')
  }

  async function submit() {
    if (!choice) return
    if (choice.kind === 'new' && !title.trim()) return setError('Give the song a title.')
    setBusy(true)
    setError('')
    try {
      const song = await resolveSong(queryClient, choice, title, songs.data ?? [])
      // The song is in the library now; if saving the lineup fails, a retry reuses it.
      setChoice({ kind: 'existing', song })
      await saveLineup(queryClient, event.id, [...toInputs(event.lineup), toItem(song.id, extras)])
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the song')
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Add song"
      onClose={onClose}
      onSubmit={choice ? submit : undefined}
      dirty={choice !== null}
      footer={
        <>
          <button type="button" onClick={onClose}>Cancel</button>
          {choice && (
            <button className="primary" disabled={busy}>{busy ? 'Adding…' : 'Add to lineup'}</button>
          )}
        </>
      }
    >
      {choice ? (
        <>
          <ChosenSong choice={choice} title={title} setTitle={setTitle} onChange={() => setChoice(null)} />
          <ExtraFields
            value={extras}
            onChange={setExtras}
            labels={labels}
            defaultYoutube={choice.kind === 'existing' ? choice.song.youtube_url : null}
          />
          {error && <p className="error" role="alert">{error}</p>}
        </>
      ) : (
        <SongPicker songs={songs.data ?? []} loading={songs.isPending} onPick={pick} />
      )}
    </Modal>
  )
}

/** Edit one lineup row: its label, link and note, swap the song, or remove it. */
export function LineupItemModal({ event, index, onClose }: { event: EventDetail; index: number; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { songs, labels } = useLibrary()
  const item = event.lineup[index]
  const initial: Extras = { label: item.label ?? '', youtube: item.youtube_url_override ?? '', note: item.note ?? '' }
  const [choice, setChoice] = useState<SongChoice>({ kind: 'existing', song: item.song })
  const [picking, setPicking] = useState(false)
  const [title, setTitle] = useState('')
  const [extras, setExtras] = useState<Extras>(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmingRemove, setConfirmingRemove] = useState(false)

  const dirty =
    picking ||
    choice.kind === 'new' ||
    choice.song.id !== item.song.id ||
    JSON.stringify(extras) !== JSON.stringify(initial)

  async function submit() {
    if (choice.kind === 'new' && !title.trim()) return setError('Give the song a title.')
    setBusy(true)
    setError('')
    try {
      const song = await resolveSong(queryClient, choice, title, songs.data ?? [])
      setChoice({ kind: 'existing', song })
      const items = toInputs(event.lineup)
      items[index] = toItem(song.id, extras)
      await saveLineup(queryClient, event.id, items)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
      setBusy(false)
    }
  }

  async function remove() {
    await saveLineup(queryClient, event.id, toInputs(event.lineup).filter((_, i) => i !== index))
    onClose()
  }

  return (
    <Modal
      title={`Edit song ${index + 1}`}
      onClose={onClose}
      onSubmit={picking ? undefined : submit}
      dirty={dirty}
      footer={
        <>
          <button type="button" className="danger footer-start" onClick={() => setConfirmingRemove(true)}>
            Remove from lineup
          </button>
          <button type="button" onClick={picking ? () => setPicking(false) : onClose}>
            {picking ? 'Back' : 'Cancel'}
          </button>
          {!picking && <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>}
        </>
      }
    >
      {picking ? (
        <SongPicker
          songs={songs.data ?? []}
          loading={songs.isPending}
          onPick={(c) => {
            setChoice(c)
            setTitle(c.kind === 'new' ? c.title : '')
            setPicking(false)
          }}
        />
      ) : (
        <>
          <ChosenSong choice={choice} title={title} setTitle={setTitle} onChange={() => setPicking(true)} />
          <ExtraFields
            value={extras}
            onChange={setExtras}
            labels={labels}
            defaultYoutube={choice.kind === 'existing' ? choice.song.youtube_url : null}
          />
          {error && <p className="error" role="alert">{error}</p>}
        </>
      )}
      {confirmingRemove && (
        <ConfirmDialog
          title={`Remove "${item.song.title}" from this lineup?`}
          confirmLabel="Remove"
          danger
          onConfirm={remove}
          onCancel={() => setConfirmingRemove(false)}
        >
          <p>The song stays in the library.</p>
        </ConfirmDialog>
      )}
    </Modal>
  )
}
