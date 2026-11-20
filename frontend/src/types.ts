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
