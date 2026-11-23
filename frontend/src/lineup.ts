import type { QueryClient } from '@tanstack/react-query'
import { api } from './api.ts'
import type { EventDetail, LineupItem, LineupItemInput, Song } from './types.ts'

export const orNull = (s: string) => (s.trim() ? s.trim() : null)

/** The saved lineup in the shape the API takes back. */
export function toInputs(items: LineupItem[]): LineupItemInput[] {
  return items.map((i) => ({
    song_id: i.song.id,
    label: i.label,
    youtube_url_override: i.youtube_url_override,
    note: i.note,
  }))
}

/** Replace the event's whole lineup and refresh the cached event, list and suggestions. */
export async function saveLineup(
  queryClient: QueryClient,
  eventId: number,
  items: LineupItemInput[],
): Promise<EventDetail> {
  const saved = await api<EventDetail>(`/api/admin/events/${eventId}/lineup`, { method: 'PUT', json: items })
  queryClient.setQueryData(['event', String(eventId)], saved)
  queryClient.invalidateQueries({ queryKey: ['events'] })
  queryClient.invalidateQueries({ queryKey: ['suggestions'] })
  queryClient.invalidateQueries({ queryKey: ['songs'] })
  return saved
}

/** Add a song to the library with just its title; lyrics and chords come later. */
export async function createSong(queryClient: QueryClient, title: string): Promise<Song> {
  const song = await api<Song>('/api/admin/songs', { method: 'POST', json: { title: title.trim() } })
  queryClient.invalidateQueries({ queryKey: ['songs'] })
  return song
}

/** Library songs matching the search, best first: exact title, then starts-with, then contains. */
export function searchSongs(songs: Song[], query: string): Song[] {
  const q = query.trim().toLowerCase()
  if (!q) return [...songs].sort((a, b) => a.title.localeCompare(b.title))
  const rank = (s: Song) => {
    const t = s.title.toLowerCase()
    if (t === q) return 0
    if (t.startsWith(q)) return 1
    if (t.includes(q)) return 2
    if ((s.author ?? '').toLowerCase().includes(q)) return 3
    return -1
  }
  return songs
    .map((s) => [rank(s), s] as const)
    .filter(([r]) => r >= 0)
    .sort((a, b) => a[0] - b[0] || a[1].title.localeCompare(b[1].title))
    .map(([, s]) => s)
}

/** True when the typed text is already a song title (ignoring case and outer spaces). */
export function hasExactTitle(songs: Song[], query: string): boolean {
  const q = query.trim().toLowerCase()
  return songs.some((s) => s.title.trim().toLowerCase() === q)
}
