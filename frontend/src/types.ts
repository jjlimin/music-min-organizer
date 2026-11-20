export type ChordFile = { name: string; mime: string }

export type Song = {
  id: number
  title: string
  author: string | null
  lyrics: string
  youtube_url: string | null
  chord_file: ChordFile | null
  usage_count: number
  created_at: string
  updated_at: string
}

export type SongInput = {
  title: string
  author: string | null
  lyrics: string
  youtube_url: string | null
}

export type EventStatus = 'draft' | 'final'

export type SongSummary = {
  id: number
  title: string
  author: string | null
  lyrics: string
  youtube_url: string | null
  chord_file: ChordFile | null
}

export type LineupItem = {
  id: number
  position: number
  label: string | null
  youtube_url_override: string | null
  note: string | null
  video_url: string | null
  song: SongSummary
}

export type EventSummary = {
  id: number
  name: string
  event_type: string | null
  date: string
  time: string | null
  location: string | null
  status: EventStatus
  item_count: number
}

export type EventDetail = EventSummary & {
  notes: string | null
  playlist_url: string | null
  created_at: string
  updated_at: string
  lineup: LineupItem[]
}

export type EventInput = {
  name: string
  event_type: string | null
  date: string
  time: string | null
  location: string | null
  notes: string | null
  playlist_url: string | null
  status: EventStatus
}

export type LineupItemInput = {
  song_id: number
  label: string | null
  youtube_url_override: string | null
  note: string | null
}

export type Suggestions = { event_types: string[]; labels: string[] }
