import type { EventDetail, LineupItem, Song } from '../types.ts'

// Test data builders: a valid object by default, override only what the test cares about.

export const makeSong = (overrides: Partial<Song> = {}): Song => ({
  id: 1,
  title: 'Amazing Grace',
  author: null,
  lyrics: '',
  youtube_url: null,
  chord_file: null,
  usage_count: 0,
  created_at: '2026-12-01T10:00:00',
  updated_at: '2026-12-01T10:00:00',
  ...overrides,
})

export const makeItem = (id: number, song: Song, overrides: Partial<LineupItem> = {}): LineupItem => ({
  id,
  position: id,
  label: null,
  youtube_url_override: null,
  note: null,
  video_url: null,
  song,
  ...overrides,
})

export const makeEvent = (overrides: Partial<EventDetail> = {}): EventDetail => ({
  id: 3,
  name: 'Sunday Mass',
  event_type: 'Mass',
  date: '2026-12-27',
  time: '10:00',
  location: null,
  status: 'draft',
  item_count: 0,
  notes: null,
  playlist_url: null,
  created_at: '2026-12-01T10:00:00',
  updated_at: '2026-12-01T10:00:00',
  lineup: [],
  ...overrides,
})
