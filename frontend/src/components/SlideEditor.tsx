import { Fragment } from 'react'
import { fromSlides, joinSlides, slideFontCqw, splitSlide, toSlides } from '../lyrics.ts'

type Props = {
  lyrics: string
  /** When given, the admin can click between lines to split and between slides to join. */
  onChange?: (lyrics: string) => void
  emptyText?: string
}

/** Lyrics shown as slide-shaped cards. Optionally editable (split / join). */
export default function SlideEditor({ lyrics, onChange, emptyText = 'No lyrics yet.' }: Props) {
  const slides = toSlides(lyrics)
  if (slides.length === 0) return <p className="muted small">{emptyText}</p>

  const update = (next: string[][]) => onChange?.(fromSlides(next))

  return (
    <div className="slides">
      {slides.map((slide, i) => (
        <Fragment key={i}>
          <div className="slide" data-testid="slide">
            <div className="slide-text" style={{ fontSize: `${slideFontCqw(slide)}cqw` }}>
              {slide.map((line, j) => (
                <Fragment key={j}>
                  {onChange && j > 0 && (
                    <button
                      type="button"
                      className="slide-split"
                      title="Start a new slide here"
                      aria-label={`Split slide ${i + 1} before line ${j + 1}`}
                      onClick={() => update(splitSlide(slides, i, j))}
                    >
                      <span>split here</span>
                    </button>
                  )}
                  <div className="slide-line">{line}</div>
                </Fragment>
              ))}
            </div>
            <span className="slide-num">{i + 1}</span>
          </div>
          {onChange && i < slides.length - 1 && (
            <button
              type="button"
              className="slide-join"
              title="Join these two slides"
              aria-label={`Join slide ${i + 1} and ${i + 2}`}
              onClick={() => update(joinSlides(slides, i))}
            >
              join ↕
            </button>
          )}
        </Fragment>
      ))}
    </div>
  )
}
