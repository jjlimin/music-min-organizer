import { describe, expect, it } from 'vitest'
import fixtures from '../../shared/lyrics_chunk_fixtures.json'
import { chunkLyrics, fromSlides, joinSlides, splitSlide, toSlides } from './lyrics.ts'

describe('chunkLyrics matches shared fixtures', () => {
  for (const f of fixtures) {
    it(f.name, () => {
      expect(chunkLyrics(f.input)).toEqual(f.chunks)
    })
  }
})

describe('slide editing', () => {
  const text = 'A1\nA2\nA3\n\nB1'

  it('splits a slide at a line', () => {
    const slides = splitSlide(toSlides(text), 0, 2)
    expect(fromSlides(slides)).toBe('A1\nA2\n\nA3\n\nB1')
  })

  it('ignores splits at the edges', () => {
    expect(splitSlide(toSlides(text), 0, 0)).toEqual(toSlides(text))
    expect(splitSlide(toSlides(text), 0, 3)).toEqual(toSlides(text))
  })

  it('joins two slides', () => {
    expect(fromSlides(joinSlides(toSlides(text), 0))).toBe('A1\nA2\nA3\nB1')
  })

  it('round-trips through the chunking rule', () => {
    const edited = fromSlides(splitSlide(toSlides(text), 0, 1))
    expect(chunkLyrics(edited)).toEqual(['A1', 'A2\nA3', 'B1'])
  })
})
