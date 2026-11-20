import { useQueryClient } from '@tanstack/react-query'
import { api } from '../api.ts'
import type { Song } from '../types.ts'

/** One lineup row while editing. `key` is a stable client-side id for React. */
export type DraftItem = {
  key: string
  song_id: number | null
  label: string
  youtube_url_override: string
  note: string
}

let counter = 0
export const newKey = () => `item-${Date.now()}-${counter++}`

export function emptyItem(): DraftItem {
  return { key: newKey(), song_id: null, label: '', youtube_url_override: '', note: '' }
}

type Props = {
  items: DraftItem[]
  onChange: (items: DraftItem[]) => void
  songs: Song[]
  labels: string[]
}

export default function LineupEditor({ items, onChange, songs, labels }: Props) {
  const queryClient = useQueryClient()

  const update = (index: number, patch: Partial<DraftItem>) =>
    onChange(items.map((it, i) => (i === index ? { ...it, ...patch } : it)))

  const move = (index: number, delta: number) => {
    const target = index + delta
    if (target < 0 || target >= items.length) return
    const next = [...items]
    ;[next[index], next[target]] = [next[target], next[index]]
    onChange(next)
  }

  const remove = (index: number) => onChange(items.filter((_, i) => i !== index))

  async function createSong(index: number) {
    const title = prompt('Title of the new song:')?.trim()
    if (!title) return
    try {
      const song = await api<Song>('/api/admin/songs', { method: 'POST', json: { title } })
      queryClient.setQueryData<Song[]>(['songs', ''], (old) =>
        [...(old ?? []), song].sort((a, b) => a.title.localeCompare(b.title)),
      )
      queryClient.invalidateQueries({ queryKey: ['songs'] })
      update(index, { song_id: song.id })
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not create the song')
    }
  }

  return (
    <div className="stack">
      <datalist id="label-suggestions">
        {labels.map((l) => <option key={l} value={l} />)}
      </datalist>
      {items.length === 0 && <p className="muted">No songs in the lineup yet.</p>}
      <ol className="lineup-edit">
        {items.map((item, i) => {
          const song = songs.find((s) => s.id === item.song_id)
          return (
            <li key={item.key} className="card lineup-row" data-testid="lineup-row">
              <span className="lineup-pos">{i + 1}</span>
              <div className="lineup-fields">
                <label>
                  Label
                  <input
                    list="label-suggestions"
                    placeholder="e.g. Entrance"
                    value={item.label}
                    onChange={(e) => update(i, { label: e.target.value })}
                  />
                </label>
                <label>
                  Song
                  <div className="row" style={{ flexWrap: 'nowrap' }}>
                    <select
                      value={item.song_id ?? ''}
                      onChange={(e) => update(i, { song_id: e.target.value ? Number(e.target.value) : null })}
                      style={{ flex: 1 }}
                    >
                      <option value="">Choose a song…</option>
                      {songs.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}{s.author ? ` (${s.author})` : ''}
                        </option>
                      ))}
                    </select>
                    <button type="button" className="icon" title="Add a new song to the library" onClick={() => createSong(i)}>
                      + New
                    </button>
                  </div>
                </label>
                <label>
                  YouTube version for this event
                  <input
                    type="url"
                    placeholder={song?.youtube_url ? `Default: ${song.youtube_url}` : 'Optional link'}
                    value={item.youtube_url_override}
                    onChange={(e) => update(i, { youtube_url_override: e.target.value })}
                  />
                </label>
                <label>
                  Note
                  <input
                    placeholder="e.g. Skip verse 3"
                    value={item.note}
                    onChange={(e) => update(i, { note: e.target.value })}
                  />
                </label>
              </div>
              <div className="lineup-actions">
                <button type="button" className="icon" aria-label={`Move item ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                <button type="button" className="icon" aria-label={`Move item ${i + 1} down`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</button>
                <button type="button" className="icon danger" aria-label={`Remove item ${i + 1}`} onClick={() => remove(i)}>✕</button>
              </div>
            </li>
          )
        })}
      </ol>
      <div>
        <button type="button" onClick={() => onChange([...items, emptyItem()])}>+ Add song to lineup</button>
      </div>
    </div>
  )
}
