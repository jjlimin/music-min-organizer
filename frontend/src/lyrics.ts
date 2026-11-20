/**
 * Lyric chunking rule shared by slides, print and previews.
 * Mirrors backend/app/lyrics.py; both are tested against shared/lyrics_chunk_fixtures.json.
 *
 * A blank or whitespace-only line starts a new chunk. Trailing whitespace is trimmed
 * from each line, leading indentation is kept, empty chunks are dropped.
 */
export function chunkLyrics(text: string): string[] {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n')
  const chunks: string[] = []
  let current: string[] = []
  for (const line of lines) {
    if (line.trim() === '') {
      if (current.length) {
        chunks.push(current.join('\n'))
        current = []
      }
    } else {
      current.push(line.replace(/\s+$/, ''))
    }
  }
  if (current.length) chunks.push(current.join('\n'))
  return chunks
}

/** Lyrics as slides, each slide a list of lines. */
export function toSlides(text: string): string[][] {
  return chunkLyrics(text).map((c) => c.split('\n'))
}

/** Turn slides back into lyrics text (one blank line between slides). */
export function fromSlides(slides: string[][]): string {
  return slides
    .filter((s) => s.length > 0)
    .map((s) => s.join('\n'))
    .join('\n\n')
}

/** Split slide `slideIndex` so that line `lineIndex` starts a new slide. */
export function splitSlide(slides: string[][], slideIndex: number, lineIndex: number): string[][] {
  const slide = slides[slideIndex]
  if (!slide || lineIndex <= 0 || lineIndex >= slide.length) return slides
  return [
    ...slides.slice(0, slideIndex),
    slide.slice(0, lineIndex),
    slide.slice(lineIndex),
    ...slides.slice(slideIndex + 1),
  ]
}

/** Join slide `slideIndex` with the slide after it. */
export function joinSlides(slides: string[][], slideIndex: number): string[][] {
  if (slideIndex < 0 || slideIndex >= slides.length - 1) return slides
  return [
    ...slides.slice(0, slideIndex),
    [...slides[slideIndex], ...slides[slideIndex + 1]],
    ...slides.slice(slideIndex + 2),
  ]
}
