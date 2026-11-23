import { useId, useState, type KeyboardEvent } from 'react'
import { Plus } from 'lucide-react'
import { hasExactTitle, searchSongs } from '../lineup.ts'
import type { Song, SongSummary } from '../types.ts'

export type SongChoice = { kind: 'existing'; song: SongSummary } | { kind: 'new'; title: string }

type Props = {
  songs: Song[]
  loading: boolean
  onPick: (choice: SongChoice) => void
}

/**
 * Search box that is ready to type into, with matching library songs below it. The last row
 * always offers to add the typed title as a new song, so an empty library never blocks anyone.
 */
export default function SongPicker({ songs, loading, onPick }: Props) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const listId = useId()

  const matches = searchSongs(songs, query)
  // Wait for the library before offering a new song, so an existing title isn't duplicated.
  const canAddNew = !loading && query.trim() !== '' && !hasExactTitle(songs, query)
  const options: SongChoice[] = [
    ...matches.map((song) => ({ kind: 'existing' as const, song })),
    ...(canAddNew ? [{ kind: 'new' as const, title: query.trim() }] : []),
  ]
  const activeIndex = Math.min(active, options.length - 1)

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive(Math.min(activeIndex + 1, options.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive(Math.max(activeIndex - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (options[activeIndex]) onPick(options[activeIndex])
    }
  }

  const optionId = (i: number) => `${listId}-${i}`

  return (
    <div className="song-picker">
      <input
        type="text" // not "search": in Chrome, Esc there only clears the text instead of closing the popup
        enterKeyHint="search"
        role="combobox"
        aria-label="Search songs"
        aria-expanded={options.length > 0}
        aria-controls={listId}
        aria-activedescendant={options.length > 0 ? optionId(activeIndex) : undefined}
        aria-autocomplete="list"
        placeholder="Type a song title…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
        }}
        onKeyDown={onKeyDown}
        autoFocus
        autoComplete="off"
      />
      {loading && <p className="muted small">Loading songs…</p>}
      {!loading && options.length === 0 && (
        <p className="muted small picker-hint">
          {songs.length === 0
            ? 'Your song library is empty. Type a title to add the first song.'
            : 'Type a song title.'}
        </p>
      )}
      {options.length > 0 && (
        <ul className="picker-list" role="listbox" id={listId} aria-label="Songs">
          {options.map((o, i) => (
            <li
              key={o.kind === 'existing' ? o.song.id : 'new'}
              id={optionId(i)}
              role="option"
              aria-selected={i === activeIndex}
              className={`picker-option${i === activeIndex ? ' active' : ''}${o.kind === 'new' ? ' new' : ''}`}
              onMouseEnter={() => setActive(i)}
              // mousedown keeps focus in the search box
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(o)}
            >
              {o.kind === 'existing' ? (
                <>
                  <strong>{o.song.title}</strong>
                  {o.song.author && <span className="muted small"> · {o.song.author}</span>}
                </>
              ) : (
                <>
                  <Plus size={16} aria-hidden="true" />
                  <span>Add “{o.title}” as new song</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
