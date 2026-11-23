import { describe, expect, it } from 'vitest'
import { hasExactTitle, searchSongs } from './lineup.ts'
import type { Song } from './types.ts'

const song = (id: number, title: string, author: string | null = null): Song => ({
  id, title, author, lyrics: '', youtube_url: null, chord_file: null, usage_count: 0, created_at: '', updated_at: '',
})

const library = [
  song(1, 'Amazing Grace', 'John Newton'),
  song(2, 'Grace Alone'),
  song(3, 'How Great Thou Art'),
  song(4, 'Here I Am, Lord', 'Dan Schutte'),
]

describe('searchSongs', () => {
  it('lists every song alphabetically when nothing is typed', () => {
    expect(searchSongs(library, '  ').map((s) => s.id)).toEqual([1, 2, 4, 3])
  })

  it('ranks exact title, then starts-with, then contains, then author', () => {
    expect(searchSongs(library, 'grace').map((s) => s.id)).toEqual([2, 1])
    expect(searchSongs(library, 'amazing grace').map((s) => s.id)).toEqual([1])
    expect(searchSongs(library, 'schutte').map((s) => s.id)).toEqual([4])
  })

  it('returns nothing for an unknown title', () => {
    expect(searchSongs(library, 'Silent Night')).toEqual([])
  })
})

describe('hasExactTitle', () => {
  it('ignores case and outer spaces', () => {
    expect(hasExactTitle(library, '  amazing GRACE ')).toBe(true)
    expect(hasExactTitle(library, 'Amazing')).toBe(false)
    expect(hasExactTitle([], 'Anything')).toBe(false)
  })
})
